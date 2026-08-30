import { type Card } from "./card";

export type PlayerId = string;

export type PlayerStatus = "ALIVE" | "ELIMINATED";

/** Full player record — server only. */
export interface Player {
  readonly id: PlayerId;
  readonly name: string;
  /** Seat index; turn order is by seat. */
  readonly seat: number;
  readonly status: PlayerStatus;
  readonly hand: readonly Card[];
}

/** What other players may know about a player. */
export interface PublicPlayer {
  readonly id: PlayerId;
  readonly name: string;
  readonly seat: number;
  readonly status: PlayerStatus;
  readonly handSize: number;
}
