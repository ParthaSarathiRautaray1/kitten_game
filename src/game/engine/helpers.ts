import { type TimerConfig } from "../rules/config";
import { type Card, type GameState, type Player, type PlayerId } from "../types";
import { reject } from "./errors";

/** Players ordered by seat; the array in state is kept in this order already. */
export function playersBySeat(state: GameState): readonly Player[] {
  return [...state.players].sort((a, b) => a.seat - b.seat);
}

export function getPlayer(state: GameState, playerId: PlayerId): Player | undefined {
  return state.players.find((p) => p.id === playerId);
}

export function requirePlayer(state: GameState, playerId: PlayerId): Player {
  const player = getPlayer(state, playerId);
  if (!player) reject("UNKNOWN_PLAYER", `Player ${playerId} is not in this game`);
  return player;
}

export function alivePlayers(state: GameState): readonly Player[] {
  return state.players.filter((p) => p.status === "ALIVE");
}

export function isAlive(player: Player): boolean {
  return player.status === "ALIVE";
}

/** Return a new state with one player replaced by a patched copy. */
export function updatePlayer(
  state: GameState,
  playerId: PlayerId,
  patch: Partial<Omit<Player, "id">>,
): GameState {
  return {
    ...state,
    players: state.players.map((p) => (p.id === playerId ? { ...p, ...patch } : p)),
  };
}

export function setHand(state: GameState, playerId: PlayerId, hand: readonly Card[]): GameState {
  return updatePlayer(state, playerId, { hand });
}

export function pushDiscard(state: GameState, cards: readonly Card[]): GameState {
  return cards.length === 0 ? state : { ...state, discard: [...state.discard, ...cards] };
}

/**
 * The next living player after `fromId` in the current direction. Works even
 * when `fromId` has just been eliminated (we walk seats, not living players).
 * Throws if nobody else is alive — callers must check for a winner first.
 */
export function nextAlivePlayerId(state: GameState, fromId: PlayerId): PlayerId {
  const seats = playersBySeat(state);
  const start = seats.findIndex((p) => p.id === fromId);
  if (start === -1) reject("UNKNOWN_PLAYER", `Player ${fromId} is not in this game`);
  const n = seats.length;
  for (let step = 1; step <= n; step++) {
    const index = (((start + step * state.turnDirection) % n) + n) % n;
    const candidate = seats[index] as Player;
    if (isAlive(candidate)) return candidate.id;
  }
  throw new Error("nextAlivePlayerId: no living players");
}

/** Deadline for a timer, or `null` when the game runs without timers. */
export function deadlineFor(
  state: GameState,
  timer: keyof TimerConfig,
  now: number,
): number | null {
  return state.rules.timers ? now + state.rules.timers[timer] : null;
}
