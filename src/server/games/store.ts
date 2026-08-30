import { type GameAction, type GameEvent, type GameState } from "@/game/types";
import { type RuleConfig } from "@/game/rules";

/**
 * What the game service needs from persistence. `server/db/game-repository`
 * implements it on Prisma (`prisma-store.ts`); tests use an in-memory
 * implementation (`src/test/memory-game-store.ts`).
 *
 * Implementations throw `StaleStateError`, `DuplicateActionError` and
 * `DuplicateJoinCodeError` from `server/db/errors` — the service maps them.
 */

export interface StoredGame {
  readonly id: string;
  readonly code: string;
  readonly hostId: string;
  readonly seed: string;
  readonly state: GameState;
}

export interface StoreCreateInput {
  readonly id: string;
  readonly code: string;
  readonly hostId: string;
  readonly hostName: string;
  readonly rules: RuleConfig;
  readonly state: GameState;
  readonly seed: string;
}

export interface StoreLobbyInput {
  readonly gameId: string;
  readonly expectedVersion: number;
  readonly state: GameState;
  readonly joined?: { readonly userId: string; readonly seat: number; readonly name: string };
  readonly left?: string;
}

export interface StoreCommitInput {
  readonly gameId: string;
  readonly expectedVersion: number;
  readonly action: GameAction;
  readonly nextState: GameState;
  readonly events: readonly GameEvent[];
}

export interface GameStore {
  create(input: StoreCreateInput): Promise<StoredGame>;
  findById(gameId: string): Promise<StoredGame | null>;
  findByCode(code: string): Promise<StoredGame | null>;
  /** Version produced by a previously applied `actionId`, or `null` if new. */
  findAppliedAction(gameId: string, actionId: string): Promise<number | null>;
  saveLobbyState(input: StoreLobbyInput): Promise<void>;
  commitAction(input: StoreCommitInput): Promise<void>;
}

/** Receives every committed transition so it can be fanned out to clients (module 9). */
export interface Broadcaster {
  publish(gameId: string, state: GameState, events: readonly GameEvent[]): Promise<void>;
}

export const noopBroadcaster: Broadcaster = {
  async publish() {},
};
