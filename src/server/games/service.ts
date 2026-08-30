import {
  addPlayer,
  apply,
  createGame as createGameState,
  removePlayer,
  toPlayerView,
} from "@/game/engine";
import { createSeed } from "@/game/deck";
import { DEFAULT_RULES, type RuleConfig } from "@/game/rules";
import { type GameAction, type GameEvent, type GameState, type PlayerView } from "@/game/types";
import { DuplicateActionError, DuplicateJoinCodeError, StaleStateError } from "../db/errors";
import { generateJoinCode, isValidJoinCode, normalizeJoinCode } from "./codes";
import { nextDeadlineAt, waitingOn } from "./deadlines";
import { GameServiceError } from "./errors";
import { rngForAction } from "./rng";
import { submittedActionSchema, toGameAction } from "./schemas";
import { type Broadcaster, type GameStore, type StoredGame, noopBroadcaster } from "./store";

/**
 * The server-authority pipeline from docs/ARCHITECTURE.md §2, independent of
 * HTTP and of Prisma:
 *
 *   authenticate (caller) → load → authorise → version + idempotency checks
 *   → engine.apply → persist (one transaction) → broadcast → redacted view
 *
 * Every dependency is injectable so the whole flow is unit-tested against an
 * in-memory store with a fixed clock.
 */

export interface ServiceUser {
  readonly id: string;
  readonly name: string;
}

export interface GameServiceDeps {
  readonly store: GameStore;
  readonly broadcaster?: Broadcaster;
  readonly now?: () => number;
  readonly newSeed?: () => string;
  readonly newCode?: () => string;
  readonly newGameId?: () => string;
  readonly defaultRules?: RuleConfig;
}

export interface GameSummary {
  readonly gameId: string;
  readonly code: string;
  readonly hostId: string;
  readonly view: PlayerView;
}

export interface ActionOutcome {
  readonly view: PlayerView;
  /** True when `actionId` had already been applied; `view` is then the current state. */
  readonly duplicate: boolean;
}

export interface DeadlineOutcome {
  /** Whether a `TIMEOUT` was applied. */
  readonly fired: boolean;
  /** What the scheduler should wait for next, if anything. */
  readonly nextDeadlineAt: number | null;
}

interface CommitResult {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
}

const CODE_ATTEMPTS = 5;

export function createGameService(deps: GameServiceDeps) {
  const store = deps.store;
  const broadcaster = deps.broadcaster ?? noopBroadcaster;
  const now = deps.now ?? (() => Date.now());
  const newSeed = deps.newSeed ?? createSeed;
  const newCode = deps.newCode ?? generateJoinCode;
  const newGameId = deps.newGameId ?? (() => crypto.randomUUID());
  const defaultRules = deps.defaultRules ?? DEFAULT_RULES;

  async function load(gameId: string): Promise<StoredGame> {
    const game = await store.findById(gameId);
    if (!game) throw new GameServiceError("GAME_NOT_FOUND", `Game ${gameId} does not exist`);
    return game;
  }

  function requireSeat(game: StoredGame, userId: string): void {
    if (!game.state.players.some((p) => p.id === userId)) {
      throw new GameServiceError("NOT_IN_GAME", "You are not seated at this game");
    }
  }

  function summary(game: StoredGame, state: GameState, userId: string): GameSummary {
    return {
      gameId: game.id,
      code: game.code,
      hostId: game.hostId,
      view: toPlayerView(state, userId),
    };
  }

  return {
    /** Create a WAITING game hosted by `user`. Retries on join-code collisions. */
    async createGame(user: ServiceUser, rules: RuleConfig = defaultRules): Promise<GameSummary> {
      const id = newGameId();
      const state = createGameState({ id, rules, host: { id: user.id, name: user.name } });
      for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
        const code = newCode();
        try {
          const game = await store.create({
            id,
            code,
            hostId: user.id,
            hostName: user.name,
            rules,
            state,
            seed: newSeed(),
          });
          return summary(game, game.state, user.id);
        } catch (error) {
          if (!(error instanceof DuplicateJoinCodeError)) throw error;
        }
      }
      throw new Error(`Could not allocate a unique join code after ${CODE_ATTEMPTS} attempts`);
    },

    /** Seat `user` at the game with this code. Rejoining a game you are in is a no-op. */
    async joinGame(user: ServiceUser, rawCode: string): Promise<GameSummary> {
      const code = normalizeJoinCode(rawCode);
      if (!isValidJoinCode(code)) {
        throw new GameServiceError("INVALID_INPUT", "That does not look like a join code");
      }
      const game = await store.findByCode(code);
      if (!game) throw new GameServiceError("GAME_NOT_FOUND", `No game with code ${code}`);
      if (game.state.players.some((p) => p.id === user.id)) {
        return summary(game, game.state, user.id);
      }

      const result = addPlayer(game.state, { id: user.id, name: user.name });
      if (!result.ok) throw new GameServiceError(result.error.code, result.error.message);
      const seat = result.state.players.find((p) => p.id === user.id)?.seat ?? 0;
      await persistLobby(game, result.state, {
        joined: { userId: user.id, seat, name: user.name },
      });
      return summary(game, result.state, user.id);
    },

    /** Leave a game that has not started. The host cannot leave their own table. */
    async leaveGame(user: ServiceUser, gameId: string): Promise<void> {
      const game = await load(gameId);
      requireSeat(game, user.id);
      if (game.hostId === user.id) {
        throw new GameServiceError("FORBIDDEN", "The host cannot leave their own game");
      }
      const result = removePlayer(game.state, user.id);
      if (!result.ok) throw new GameServiceError(result.error.code, result.error.message);
      await persistLobby(game, result.state, { left: user.id });
    },

    /** The redacted view for a seated player. */
    async getView(user: ServiceUser, gameId: string): Promise<GameSummary> {
      const game = await load(gameId);
      requireSeat(game, user.id);
      return summary(game, game.state, user.id);
    },

    /** Same as `getView`, looked up by join code (what a URL carries). */
    async getViewByCode(user: ServiceUser, rawCode: string): Promise<GameSummary> {
      const code = normalizeJoinCode(rawCode);
      if (!isValidJoinCode(code)) {
        throw new GameServiceError("INVALID_INPUT", "That does not look like a join code");
      }
      const game = await store.findByCode(code);
      if (!game) throw new GameServiceError("GAME_NOT_FOUND", `No game with code ${code}`);
      requireSeat(game, user.id);
      return summary(game, game.state, user.id);
    },

    /**
     * Apply a client action. `input` is untrusted JSON; `user` comes from the
     * session and must match the action's `playerId`.
     */
    async submitAction(user: ServiceUser, gameId: string, input: unknown): Promise<ActionOutcome> {
      const parsed = submittedActionSchema.safeParse(input);
      if (!parsed.success) {
        throw new GameServiceError(
          "INVALID_INPUT",
          parsed.error.issues[0]?.message ?? "Bad action",
        );
      }
      const { action, expectedVersion } = toGameAction(parsed.data);
      if (action.playerId !== user.id) {
        throw new GameServiceError("FORBIDDEN", "You can only act as yourself");
      }

      const game = await load(gameId);
      requireSeat(game, user.id);
      if (action.type === "START_GAME" && game.hostId !== user.id) {
        throw new GameServiceError("FORBIDDEN", "Only the host can start the game");
      }

      if ((await store.findAppliedAction(gameId, action.actionId)) !== null) {
        return { view: toPlayerView(game.state, user.id), duplicate: true };
      }
      if (expectedVersion !== game.state.version) {
        throw new GameServiceError(
          "STALE_STATE",
          `Game is at version ${game.state.version}, you sent ${expectedVersion}`,
        );
      }

      const committed = await applyAndCommit(game, action);
      if (committed === "duplicate") {
        const fresh = await load(gameId);
        return { view: toPlayerView(fresh.state, user.id), duplicate: true };
      }
      return { view: toPlayerView(committed.state, user.id, committed.events), duplicate: false };
    },

    /**
     * Scheduler entry point: fire the pending timeout if its deadline has
     * passed. Safe to call repeatedly — the actionId is derived from the
     * version, so a double fire is a harmless duplicate.
     */
    async expireDeadline(gameId: string, at: number = now()): Promise<DeadlineOutcome> {
      const game = await load(gameId);
      const deadline = nextDeadlineAt(game.state);
      const playerId = waitingOn(game.state);
      if (deadline === null || playerId === null || at < deadline) {
        return { fired: false, nextDeadlineAt: deadline };
      }
      const action: GameAction = {
        type: "TIMEOUT",
        actionId: `timeout:${gameId}:${game.state.version}`,
        playerId,
        now: at,
      };
      const committed = await applyAndCommit(game, action, at);
      if (committed === "duplicate") {
        const fresh = await load(gameId);
        return { fired: false, nextDeadlineAt: nextDeadlineAt(fresh.state) };
      }
      return { fired: true, nextDeadlineAt: nextDeadlineAt(committed.state) };
    },
  };

  async function persistLobby(
    game: StoredGame,
    state: GameState,
    change: { joined?: { userId: string; seat: number; name: string }; left?: string },
  ): Promise<void> {
    try {
      await store.saveLobbyState({
        gameId: game.id,
        expectedVersion: game.state.version,
        state,
        ...change,
      });
    } catch (error) {
      if (error instanceof StaleStateError) {
        throw new GameServiceError("STALE_STATE", "The lobby changed, please retry");
      }
      throw error;
    }
    await broadcaster.publish(game.id, state, []);
  }

  async function applyAndCommit(
    game: StoredGame,
    action: GameAction,
    at: number = now(),
  ): Promise<CommitResult | "duplicate"> {
    const result = apply(game.state, action, {
      rng: rngForAction(game.seed, game.state.version),
      now: at,
    });
    if (!result.ok) throw new GameServiceError(result.error.code, result.error.message);

    try {
      await store.commitAction({
        gameId: game.id,
        expectedVersion: game.state.version,
        action,
        nextState: result.state,
        events: result.events,
      });
    } catch (error) {
      if (error instanceof StaleStateError) {
        throw new GameServiceError("STALE_STATE", "Someone else acted first, please retry");
      }
      if (error instanceof DuplicateActionError) return "duplicate";
      throw error;
    }
    await broadcaster.publish(game.id, result.state, result.events);
    return { state: result.state, events: result.events };
  }
}

export type GameService = ReturnType<typeof createGameService>;
