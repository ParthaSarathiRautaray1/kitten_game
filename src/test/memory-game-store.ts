import { type GameAction, type GameEvent, type GameState } from "@/game/types";
import { DuplicateActionError, DuplicateJoinCodeError, StaleStateError } from "@/server/db/errors";
import { type GameStore, type StoredGame } from "@/server/games/store";

interface Record {
  game: StoredGame;
  seats: { userId: string; seat: number; name: string }[];
  applied: Map<string, number>;
  events: { sequence: number; version: number; event: GameEvent }[];
  actions: GameAction[];
}

/**
 * In-memory `GameStore` for unit tests. Mirrors the Prisma repository's
 * semantics: optimistic lock on version, idempotent action ids, unique codes.
 */
export function createMemoryGameStore() {
  const records = new Map<string, Record>();

  const store: GameStore = {
    async create(input) {
      if ([...records.values()].some((r) => r.game.code === input.code)) {
        throw new DuplicateJoinCodeError(input.code);
      }
      const game: StoredGame = {
        id: input.id,
        code: input.code,
        hostId: input.hostId,
        seed: input.seed,
        state: input.state,
      };
      records.set(game.id, {
        game,
        seats: [{ userId: input.hostId, seat: 0, name: input.hostName }],
        applied: new Map(),
        events: [],
        actions: [],
      });
      return game;
    },

    async findById(gameId) {
      return records.get(gameId)?.game ?? null;
    },

    async findByCode(code) {
      return [...records.values()].find((r) => r.game.code === code)?.game ?? null;
    },

    async findAppliedAction(gameId, actionId) {
      return records.get(gameId)?.applied.get(actionId) ?? null;
    },

    async saveLobbyState(input) {
      const record = require_(input.gameId);
      if (record.game.state.version !== input.expectedVersion) {
        throw new StaleStateError(input.gameId, input.expectedVersion);
      }
      if (input.left !== undefined) {
        record.seats = record.seats.filter((s) => s.userId !== input.left);
      }
      if (input.joined) record.seats.push({ ...input.joined });
      for (const seat of record.seats) {
        seat.seat = input.state.players.find((p) => p.id === seat.userId)?.seat ?? seat.seat;
      }
      record.game = { ...record.game, state: input.state };
    },

    async commitAction(input) {
      const record = require_(input.gameId);
      if (record.game.state.version !== input.expectedVersion) {
        throw new StaleStateError(input.gameId, input.expectedVersion);
      }
      if (record.applied.has(input.action.actionId)) {
        throw new DuplicateActionError(input.gameId, input.action.actionId);
      }
      record.applied.set(input.action.actionId, input.nextState.version);
      record.actions.push(input.action);
      const start = record.events.length + 1;
      record.events.push(
        ...input.events.map((event, i) => ({
          sequence: start + i,
          version: input.nextState.version,
          event,
        })),
      );
      record.game = { ...record.game, state: input.nextState };
    },
  };

  function require_(gameId: string): Record {
    const record = records.get(gameId);
    if (!record) throw new Error(`memory store: unknown game ${gameId}`);
    return record;
  }

  return {
    ...store,
    /** Test helpers. */
    records,
    seatsOf: (gameId: string) => require_(gameId).seats,
    eventsOf: (gameId: string) => require_(gameId).events,
    actionsOf: (gameId: string) => require_(gameId).actions,
    stateOf: (gameId: string): GameState => require_(gameId).game.state,
  };
}

export type MemoryGameStore = ReturnType<typeof createMemoryGameStore>;
