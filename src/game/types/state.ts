import { type RuleConfig } from "../rules/config";
import { type Card, type CardId } from "./card";
import { type Player, type PlayerId } from "./player";

export type GameId = string;

export type GamePhase = "WAITING" | "PLAYING" | "FINISHED";

/** +1 = ascending seat order, -1 = descending (after Rebound). */
export type TurnDirection = 1 | -1;

/** A card play that is sitting in the reaction window, possibly under Nullify. */
export interface StagedPlay {
  readonly playerId: PlayerId;
  readonly cardIds: readonly CardId[];
  readonly targetPlayerId: PlayerId | null;
}

/** Waiting for players to Nullify (or pass) the staged play. */
export interface ReactionPending {
  readonly kind: "REACTION";
  readonly play: StagedPlay;
  /** Number of Nullify cards played on this stack so far. Odd → play is cancelled. */
  readonly nullifyCount: number;
  readonly passedBy: readonly PlayerId[];
  readonly deadlineAt: number | null;
}

/** Waiting for the Trade target to choose which card to give. */
export interface TradeResponsePending {
  readonly kind: "TRADE_RESPONSE";
  readonly fromPlayerId: PlayerId;
  readonly toPlayerId: PlayerId;
  readonly deadlineAt: number | null;
}

/** Waiting for a shielded player to put the Blast back into the deck. */
export interface BlastPlacementPending {
  readonly kind: "BLAST_PLACEMENT";
  readonly playerId: PlayerId;
  readonly blastCardId: CardId;
  readonly deadlineAt: number | null;
}

export type Pending = ReactionPending | TradeResponsePending | BlastPlacementPending | null;

/**
 * Complete, authoritative game state. Lives only on the server.
 * Never send this to a client — use `PlayerView` instead.
 */
export interface GameState {
  readonly id: GameId;
  readonly phase: GamePhase;
  readonly rules: RuleConfig;
  /** Increments on every applied action. Used for optimistic concurrency. */
  readonly version: number;
  readonly players: readonly Player[];
  readonly currentPlayerId: PlayerId | null;
  readonly turnDirection: TurnDirection;
  /** Turns the current player still owes (≥ 1 while PLAYING). */
  readonly turnsRemaining: number;
  /** Top of deck is index 0. */
  readonly deck: readonly Card[];
  /** Most recently discarded card is last. */
  readonly discard: readonly Card[];
  readonly pending: Pending;
  /** Turn deadline for the current player, epoch ms, or null when timers are off. */
  readonly turnDeadlineAt: number | null;
  readonly winnerId: PlayerId | null;
}
