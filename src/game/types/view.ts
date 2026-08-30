import { type Card } from "./card";
import { type GameEvent } from "./event";
import { type PlayerId, type PublicPlayer } from "./player";
import { type GameId, type GamePhase, type TurnDirection } from "./state";

/** What the viewer is currently being asked to do, if anything. */
export type ViewerPrompt =
  | { readonly kind: "NONE" }
  | { readonly kind: "YOUR_TURN"; readonly turnsRemaining: number }
  | { readonly kind: "MAY_NULLIFY"; readonly deadlineAt: number | null }
  | {
      readonly kind: "CHOOSE_CARD_TO_GIVE";
      readonly toPlayerId: PlayerId;
      readonly deadlineAt: number | null;
    }
  | { readonly kind: "PLACE_BLAST"; readonly deckSize: number; readonly deadlineAt: number | null };

/**
 * Redacted per-player projection of `GameState`. This is the ONLY shape that
 * ever crosses the network to a browser.
 */
export interface PlayerView {
  readonly gameId: GameId;
  readonly viewerId: PlayerId;
  readonly phase: GamePhase;
  readonly version: number;
  readonly players: readonly PublicPlayer[];
  readonly hand: readonly Card[];
  readonly currentPlayerId: PlayerId | null;
  readonly turnDirection: TurnDirection;
  readonly turnsRemaining: number;
  readonly deckSize: number;
  readonly discardTop: Card | null;
  readonly prompt: ViewerPrompt;
  readonly turnDeadlineAt: number | null;
  readonly winnerId: PlayerId | null;
  /** Events since the last version the viewer saw, already redacted. */
  readonly recentEvents: readonly GameEvent[];
}
