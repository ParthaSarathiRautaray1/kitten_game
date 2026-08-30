import { type Card, type CardId } from "./card";
import { type PlayerId } from "./player";
import { type TurnDirection } from "./state";

/**
 * Events are *facts* produced by the engine after an action is applied.
 * Fields marked "private" are stripped by `redactEvent` (game/engine/view.ts)
 * for other viewers.
 */
export type GameEvent =
  | { readonly type: "GAME_STARTED"; readonly firstPlayerId: PlayerId }
  | { readonly type: "TURN_STARTED"; readonly playerId: PlayerId; readonly turnsRemaining: number }
  | {
      readonly type: "CARD_DRAWN";
      readonly playerId: PlayerId;
      /** private: only the drawer sees which card; `null` once redacted. */
      readonly card: Card | null;
    }
  | {
      readonly type: "CARD_PLAYED";
      readonly playerId: PlayerId;
      readonly cards: readonly Card[];
      readonly targetPlayerId: PlayerId | null;
    }
  | { readonly type: "REACTION_OPENED"; readonly deadlineAt: number | null }
  | { readonly type: "NULLIFY_PLAYED"; readonly playerId: PlayerId; readonly nullifyCount: number }
  | {
      readonly type: "PLAY_CANCELLED";
      readonly playerId: PlayerId;
      readonly cards: readonly Card[];
    }
  | { readonly type: "PLAY_RESOLVED"; readonly playerId: PlayerId; readonly cards: readonly Card[] }
  | { readonly type: "TURN_SKIPPED"; readonly playerId: PlayerId }
  | {
      readonly type: "STRIKE_LANDED";
      readonly targetPlayerId: PlayerId;
      readonly turnsOwed: number;
    }
  | { readonly type: "DIRECTION_REVERSED"; readonly direction: TurnDirection }
  | { readonly type: "DECK_SHUFFLED"; readonly playerId: PlayerId }
  | {
      readonly type: "CARDS_SCOUTED";
      readonly playerId: PlayerId;
      /** private: only the scout sees the cards; empty once redacted. */
      readonly cards: readonly Card[];
    }
  | {
      readonly type: "TRADE_REQUESTED";
      readonly fromPlayerId: PlayerId;
      readonly toPlayerId: PlayerId;
    }
  | {
      readonly type: "CARD_TRANSFERRED";
      readonly fromPlayerId: PlayerId;
      readonly toPlayerId: PlayerId;
      readonly reason: "TRADE" | "PAIR_STEAL";
      /** private: only the two parties see which card; `null` once redacted. */
      readonly card: Card | null;
    }
  | { readonly type: "BLAST_DRAWN"; readonly playerId: PlayerId }
  | { readonly type: "SHIELD_USED"; readonly playerId: PlayerId; readonly shieldCardId: CardId }
  | {
      readonly type: "BLAST_PLACED";
      readonly playerId: PlayerId;
      /** private: only the placer knows the position; `null` once redacted. */
      readonly position: number | null;
    }
  | { readonly type: "PLAYER_ELIMINATED"; readonly playerId: PlayerId }
  | {
      readonly type: "TIMED_OUT";
      readonly playerId: PlayerId;
      readonly what: "TURN" | "REACTION" | "TRADE" | "PLACEMENT";
    }
  | { readonly type: "GAME_FINISHED"; readonly winnerId: PlayerId };

export type GameEventType = GameEvent["type"];
