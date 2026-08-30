import { type GameState, type PlayerId } from "@/game/types";

/** The deadline the server scheduler should watch, or `null` when nothing is timed. */
export function nextDeadlineAt(state: GameState): number | null {
  if (state.phase !== "PLAYING" || !state.rules.timers) return null;
  if (state.pending) return state.pending.deadlineAt;
  return state.turnDeadlineAt;
}

/** Who is being waited on — the player a `TIMEOUT` action is attributed to. */
export function waitingOn(state: GameState): PlayerId | null {
  if (state.phase !== "PLAYING") return null;
  switch (state.pending?.kind) {
    case "REACTION":
      return state.pending.play.playerId;
    case "TRADE_RESPONSE":
      return state.pending.toPlayerId;
    case "BLAST_PLACEMENT":
      return state.pending.playerId;
    default:
      return state.currentPlayerId;
  }
}
