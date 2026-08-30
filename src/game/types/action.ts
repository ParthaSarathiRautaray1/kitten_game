import { type CardId } from "./card";
import { type PlayerId } from "./player";

/**
 * Actions are *intents* sent by a client (or the server's timer).
 * The engine validates them; nothing here is trusted.
 */
interface ActionBase {
  /** Client-generated UUID; lets the server de-duplicate retries. */
  readonly actionId: string;
  readonly playerId: PlayerId;
}

export interface StartGameAction extends ActionBase {
  readonly type: "START_GAME";
}

export interface DrawCardAction extends ActionBase {
  readonly type: "DRAW_CARD";
}

export interface PlayCardAction extends ActionBase {
  readonly type: "PLAY_CARD";
  readonly cardId: CardId;
  readonly targetPlayerId?: PlayerId;
}

export interface PlayPairAction extends ActionBase {
  readonly type: "PLAY_PAIR";
  readonly cardIds: readonly [CardId, CardId];
  readonly targetPlayerId: PlayerId;
}

export interface PlayNullifyAction extends ActionBase {
  readonly type: "PLAY_NULLIFY";
  readonly cardId: CardId;
}

export interface PassReactionAction extends ActionBase {
  readonly type: "PASS_REACTION";
}

export interface GiveCardAction extends ActionBase {
  readonly type: "GIVE_CARD";
  readonly cardId: CardId;
}

export interface PlaceBlastAction extends ActionBase {
  readonly type: "PLACE_BLAST";
  /** 0 = top of deck … deck.length = bottom. */
  readonly position: number;
}

/** Issued by the server scheduler, never by a client. */
export interface TimeoutAction extends ActionBase {
  readonly type: "TIMEOUT";
  readonly now: number;
}

export type GameAction =
  | StartGameAction
  | DrawCardAction
  | PlayCardAction
  | PlayPairAction
  | PlayNullifyAction
  | PassReactionAction
  | GiveCardAction
  | PlaceBlastAction
  | TimeoutAction;

export type GameActionType = GameAction["type"];

/** Action types a client is allowed to submit. */
export const CLIENT_ACTION_TYPES = [
  "START_GAME",
  "DRAW_CARD",
  "PLAY_CARD",
  "PLAY_PAIR",
  "PLAY_NULLIFY",
  "PASS_REACTION",
  "GIVE_CARD",
  "PLACE_BLAST",
] as const satisfies readonly GameActionType[];
