import { type RuleConfig } from "../rules/config";
import { type GameError, type GameId, type GameState, type Player, type PlayerId } from "../types";
import { EngineRejection, failure, reject } from "./errors";

/**
 * Pure lobby operations on a WAITING game. The server decides *who* may call
 * these (e.g. only the host removes players); the engine keeps the state legal.
 */

export interface NewPlayer {
  readonly id: PlayerId;
  readonly name: string;
}

export interface CreateGameInput {
  readonly id: GameId;
  readonly rules: RuleConfig;
  /** The host takes seat 0. */
  readonly host: NewPlayer;
}

export type LobbyResult =
  | { readonly ok: true; readonly state: GameState }
  | { readonly ok: false; readonly error: GameError };

export function createGame(input: CreateGameInput): GameState {
  return {
    id: input.id,
    phase: "WAITING",
    rules: input.rules,
    version: 0,
    players: [seat(input.host, 0)],
    currentPlayerId: null,
    turnDirection: 1,
    turnsRemaining: 0,
    deck: [],
    discard: [],
    pending: null,
    turnDeadlineAt: null,
    winnerId: null,
  };
}

/** Seat a new player at the end of the table. */
export function addPlayer(state: GameState, player: NewPlayer): LobbyResult {
  return lobbyStep(() => {
    requireWaiting(state);
    if (state.players.some((p) => p.id === player.id)) {
      reject("ALREADY_IN_GAME", `Player ${player.id} is already seated`);
    }
    if (state.players.length >= state.rules.maxPlayers) {
      reject("TOO_MANY_PLAYERS", `The table is full (${state.rules.maxPlayers} players)`);
    }
    const nextSeat = state.players.reduce((max, p) => Math.max(max, p.seat + 1), 0);
    return bump({ ...state, players: [...state.players, seat(player, nextSeat)] });
  });
}

/** Remove a player before the game starts; remaining seats close the gap. */
export function removePlayer(state: GameState, playerId: PlayerId): LobbyResult {
  return lobbyStep(() => {
    requireWaiting(state);
    if (!state.players.some((p) => p.id === playerId)) {
      reject("UNKNOWN_PLAYER", `Player ${playerId} is not in this game`);
    }
    const players = state.players
      .filter((p) => p.id !== playerId)
      .sort((a, b) => a.seat - b.seat)
      .map((p, i) => ({ ...p, seat: i }));
    return bump({ ...state, players });
  });
}

function seat(player: NewPlayer, index: number): Player {
  return { id: player.id, name: player.name, seat: index, status: "ALIVE", hand: [] };
}

function bump(state: GameState): GameState {
  return { ...state, version: state.version + 1 };
}

function requireWaiting(state: GameState): void {
  if (state.phase !== "WAITING") reject("GAME_ALREADY_STARTED", "The game has already started");
}

function lobbyStep(fn: () => GameState): LobbyResult {
  try {
    return { ok: true, state: fn() };
  } catch (error) {
    if (error instanceof EngineRejection) return failure(error.code, error.message);
    throw error;
  }
}
