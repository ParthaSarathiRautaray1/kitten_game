import "server-only";

import { type Prisma, type PrismaClient } from "@/generated/prisma/client";
import { type GameEvent, type GameState, type GameAction } from "@/game/types";
import { parseGameState } from "@/game/types/schemas";
import { type RuleConfig } from "@/game/rules";
import {
  DuplicateActionError,
  DuplicateJoinCodeError,
  GameNotFoundError,
  StaleStateError,
} from "./errors";
import { getPrisma } from "./client";

/** A loaded game: the row's metadata plus the validated authoritative state. */
export interface LoadedGame {
  readonly id: string;
  readonly code: string;
  readonly hostId: string;
  readonly version: number;
  /** Server-side RNG seed. Never leaves the server. */
  readonly seed: string;
  readonly state: GameState;
}

export interface CreateGameInput {
  /** Row id; when omitted Prisma generates one. Should equal `state.id`. */
  readonly id?: string;
  readonly code: string;
  readonly hostId: string;
  readonly hostName: string;
  readonly rules: RuleConfig;
  readonly state: GameState;
  readonly seed: string;
}

export interface CommitActionInput {
  readonly gameId: string;
  /** Version the caller loaded; the write fails if the row moved on. */
  readonly expectedVersion: number;
  readonly action: GameAction;
  readonly nextState: GameState;
  readonly events: readonly GameEvent[];
}

/** Persist a WAITING-phase state change (join/leave) and keep `game_players` in sync. */
export interface SaveLobbyInput {
  readonly gameId: string;
  readonly expectedVersion: number;
  readonly state: GameState;
  readonly joined?: { readonly userId: string; readonly seat: number; readonly name: string };
  readonly left?: string;
}

/** Prisma's Json column type does not accept `readonly` structures; JSON is structurally fine. */
function toJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

function toStatus(phase: GameState["phase"]): "WAITING" | "PLAYING" | "FINISHED" {
  return phase;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "P2002"
  );
}

/**
 * Data access for games. Every method takes the Prisma client as the last
 * argument so tests can inject a client bound to a test database.
 */
export const gameRepository = {
  async create(input: CreateGameInput, db: PrismaClient = getPrisma()): Promise<LoadedGame> {
    let row;
    try {
      row = await db.game.create({
        data: {
          ...(input.id !== undefined ? { id: input.id } : {}),
          code: input.code,
          hostId: input.hostId,
          rules: toJson(input.rules),
          state: toJson(input.state),
          seed: input.seed,
          version: input.state.version,
          status: toStatus(input.state.phase),
          players: {
            create: { userId: input.hostId, seat: 0, name: input.hostName },
          },
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new DuplicateJoinCodeError(input.code);
      throw error;
    }
    return {
      id: row.id,
      code: row.code,
      hostId: row.hostId,
      version: row.version,
      seed: row.seed,
      state: input.state,
    };
  },

  async findById(gameId: string, db: PrismaClient = getPrisma()): Promise<LoadedGame> {
    const row = await db.game.findUnique({ where: { id: gameId } });
    if (!row) throw new GameNotFoundError(gameId);
    return {
      id: row.id,
      code: row.code,
      hostId: row.hostId,
      version: row.version,
      seed: row.seed,
      state: parseGameState(row.state),
    };
  },

  async findByCode(code: string, db: PrismaClient = getPrisma()): Promise<LoadedGame> {
    const row = await db.game.findUnique({ where: { code } });
    if (!row) throw new GameNotFoundError(code);
    return {
      id: row.id,
      code: row.code,
      hostId: row.hostId,
      version: row.version,
      seed: row.seed,
      state: parseGameState(row.state),
    };
  },

  /** Returns the version an action produced if it was already applied, else null. */
  async findAppliedAction(
    gameId: string,
    actionId: string,
    db: PrismaClient = getPrisma(),
  ): Promise<number | null> {
    const row = await db.appliedAction.findUnique({
      where: { gameId_actionId: { gameId, actionId } },
      select: { resultVersion: true },
    });
    return row?.resultVersion ?? null;
  },

  /**
   * Persist a lobby change (join/leave) under the optimistic lock and mirror
   * the seating into `game_players`.
   */
  async saveLobbyState(input: SaveLobbyInput, db: PrismaClient = getPrisma()): Promise<void> {
    const { gameId, expectedVersion, state } = input;
    await db.$transaction(async (tx) => {
      const updated = await tx.game.updateMany({
        where: { id: gameId, version: expectedVersion },
        data: { state: toJson(state), version: state.version, status: toStatus(state.phase) },
      });
      if (updated.count !== 1) throw new StaleStateError(gameId, expectedVersion);

      if (input.left !== undefined) {
        await tx.gamePlayer.deleteMany({ where: { gameId, userId: input.left } });
      }
      if (input.joined) {
        await tx.gamePlayer.create({ data: { gameId, ...input.joined } });
      }
      // Seats may have shifted down after a leave; walk in seat order so the
      // (gameId, seat) unique constraint is never violated mid-transaction.
      const seats = [...state.players].sort((a, b) => a.seat - b.seat);
      for (const player of seats) {
        await tx.gamePlayer.updateMany({
          where: { gameId, userId: player.id },
          data: { seat: player.seat },
        });
      }
    });
  },

  /**
   * Atomically persist the result of one engine action:
   * state update (optimistic lock), event log append, idempotency record.
   */
  async commitAction(input: CommitActionInput, db: PrismaClient = getPrisma()): Promise<void> {
    const { gameId, expectedVersion, action, nextState, events } = input;

    await db.$transaction(async (tx) => {
      const updated = await tx.game.updateMany({
        where: { id: gameId, version: expectedVersion },
        data: {
          state: toJson(nextState),
          version: nextState.version,
          status: toStatus(nextState.phase),
          winnerId: nextState.winnerId,
          ...(nextState.phase === "PLAYING" && expectedVersion === 0
            ? { startedAt: new Date() }
            : {}),
          ...(nextState.phase === "FINISHED" ? { finishedAt: new Date() } : {}),
        },
      });
      if (updated.count !== 1) throw new StaleStateError(gameId, expectedVersion);

      try {
        await tx.appliedAction.create({
          data: {
            gameId,
            actionId: action.actionId,
            playerId: action.playerId,
            type: action.type,
            resultVersion: nextState.version,
          },
        });
      } catch (error) {
        if (isUniqueViolation(error)) throw new DuplicateActionError(gameId, action.actionId);
        throw error;
      }

      if (events.length > 0) {
        const last = await tx.gameEvent.aggregate({
          where: { gameId },
          _max: { sequence: true },
        });
        const start = (last._max.sequence ?? 0) + 1;
        await tx.gameEvent.createMany({
          data: events.map((event, i) => ({
            gameId,
            sequence: start + i,
            version: nextState.version,
            type: event.type,
            payload: toJson(event),
          })),
        });
      }
    });
  },

  /** Events after `afterSequence`, oldest first. Unredacted — callers must redact per viewer. */
  async listEvents(
    gameId: string,
    afterSequence = 0,
    db: PrismaClient = getPrisma(),
  ): Promise<readonly { sequence: number; version: number; event: GameEvent }[]> {
    const rows = await db.gameEvent.findMany({
      where: { gameId, sequence: { gt: afterSequence } },
      orderBy: { sequence: "asc" },
    });
    return rows.map((row) => ({
      sequence: row.sequence,
      version: row.version,
      event: row.payload as unknown as GameEvent,
    }));
  },
};
