import { type Rng } from "../deck/rng";
import { type GameError, type GameEvent, type GameState } from "../types";

/**
 * Everything the engine needs from the outside world. The engine itself
 * never touches `Math.random` or `Date.now` — both are injected so results
 * are reproducible and the server stays the only source of randomness.
 */
export interface EngineContext {
  readonly rng: Rng;
  /** Current time, epoch ms. Used to stamp deadlines when timers are enabled. */
  readonly now: number;
}

export interface ApplySuccess {
  readonly ok: true;
  readonly state: GameState;
  /** Facts describing what happened, in order. Empty only for no-op actions. */
  readonly events: readonly GameEvent[];
}

export interface ApplyFailure {
  readonly ok: false;
  readonly error: GameError;
}

export type ApplyResult = ApplySuccess | ApplyFailure;

/**
 * Internal working result of one transition. Handlers append to `events`
 * and return the next state; `apply` wraps the final `Step` in an `ApplyResult`.
 */
export interface Step {
  readonly state: GameState;
  readonly events: GameEvent[];
}
