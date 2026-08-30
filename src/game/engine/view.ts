import {
  type GameEvent,
  type GameState,
  type PlayerId,
  type PlayerView,
  type PublicPlayer,
  type ViewerPrompt,
} from "../types";
import { getPlayer, playersBySeat } from "./helpers";

/**
 * Project the server-only `GameState` into what one viewer may see.
 * `events` are the events produced since the viewer's last known version;
 * they are redacted here so callers cannot forget to.
 */
export function toPlayerView(
  state: GameState,
  viewerId: PlayerId,
  events: readonly GameEvent[] = [],
): PlayerView {
  const viewer = getPlayer(state, viewerId);
  return {
    gameId: state.id,
    viewerId,
    phase: state.phase,
    version: state.version,
    players: playersBySeat(state).map(toPublicPlayer),
    hand: viewer?.hand ?? [],
    currentPlayerId: state.currentPlayerId,
    turnDirection: state.turnDirection,
    turnsRemaining: state.turnsRemaining,
    deckSize: state.deck.length,
    discardTop: state.discard[state.discard.length - 1] ?? null,
    prompt: promptFor(state, viewerId),
    turnDeadlineAt: state.turnDeadlineAt,
    winnerId: state.winnerId,
    recentEvents: events.map((event) => redactEvent(event, viewerId)),
  };
}

export function toPublicPlayer(player: GameState["players"][number]): PublicPlayer {
  return {
    id: player.id,
    name: player.name,
    seat: player.seat,
    status: player.status,
    handSize: player.hand.length,
  };
}

/** What, if anything, the viewer is being asked to do right now. */
export function promptFor(state: GameState, viewerId: PlayerId): ViewerPrompt {
  const viewer = getPlayer(state, viewerId);
  if (state.phase !== "PLAYING" || !viewer || viewer.status !== "ALIVE") return { kind: "NONE" };

  const pending = state.pending;
  switch (pending?.kind) {
    case "REACTION":
      return pending.passedBy.includes(viewerId)
        ? { kind: "NONE" }
        : { kind: "MAY_NULLIFY", deadlineAt: pending.deadlineAt };
    case "TRADE_RESPONSE":
      return pending.toPlayerId === viewerId
        ? {
            kind: "CHOOSE_CARD_TO_GIVE",
            toPlayerId: pending.fromPlayerId,
            deadlineAt: pending.deadlineAt,
          }
        : { kind: "NONE" };
    case "BLAST_PLACEMENT":
      return pending.playerId === viewerId
        ? { kind: "PLACE_BLAST", deckSize: state.deck.length, deadlineAt: pending.deadlineAt }
        : { kind: "NONE" };
    default:
      return state.currentPlayerId === viewerId
        ? { kind: "YOUR_TURN", turnsRemaining: state.turnsRemaining }
        : { kind: "NONE" };
  }
}

/** Strip private payloads from an event unless `viewerId` is entitled to them. */
export function redactEvent(event: GameEvent, viewerId: PlayerId): GameEvent {
  switch (event.type) {
    case "CARD_DRAWN":
      return event.playerId === viewerId ? event : { ...event, card: null };
    case "CARDS_SCOUTED":
      return event.playerId === viewerId ? event : { ...event, cards: [] };
    case "CARD_TRANSFERRED":
      return event.fromPlayerId === viewerId || event.toPlayerId === viewerId
        ? event
        : { ...event, card: null };
    case "BLAST_PLACED":
      return event.playerId === viewerId ? event : { ...event, position: null };
    default:
      return event;
  }
}
