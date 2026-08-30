import { type GameEvent, type GameState, type PlayerId } from "../types";
import { deadlineFor, nextAlivePlayerId } from "./helpers";

/**
 * Hand the turn to `playerId` who owes `turnsRemaining` turns. Clears any
 * pending obligation and (re)arms the turn timer.
 */
export function startTurn(
  state: GameState,
  playerId: PlayerId,
  turnsRemaining: number,
  now: number,
  events: GameEvent[],
): GameState {
  events.push({ type: "TURN_STARTED", playerId, turnsRemaining });
  return {
    ...state,
    currentPlayerId: playerId,
    turnsRemaining,
    pending: null,
    turnDeadlineAt: deadlineFor(state, "turnMs", now),
  };
}

/**
 * The current player has completed one turn (drew, or played Skip/Rebound).
 * If they still owe turns they go again; otherwise play passes on.
 */
export function endTurn(state: GameState, now: number, events: GameEvent[]): GameState {
  const current = state.currentPlayerId;
  if (current === null) throw new Error("endTurn: no current player");
  if (state.turnsRemaining > 1) {
    return startTurn(state, current, state.turnsRemaining - 1, now, events);
  }
  return startTurn(state, nextAlivePlayerId(state, current), 1, now, events);
}
