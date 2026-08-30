import { type Card, type PlayerId, type PlayerView } from "@/game/types";
import { describeEvent } from "./board-model";

/*
 * The table-talk log, as a pure reducer. `useEventLog` is only a thin React
 * wrapper around this, so every folding rule is unit-testable in Node.
 */

export interface LogEntry {
  readonly id: string;
  readonly text: string;
}

export interface EventLog {
  /** Newest last, capped at `MAX_ENTRIES`. */
  readonly entries: readonly LogEntry[];
  /** Cards the viewer last Scouted, kept only while that peek is still accurate. */
  readonly scoutedTop: readonly Card[] | null;
  /** Narration of the play currently in the reaction window, if any. */
  readonly lastPlay: string | null;
  /** Who went out, earliest first. Drives the final standings. */
  readonly eliminationOrder: readonly PlayerId[];
}

export interface LogState extends EventLog {
  readonly version: number;
}

export const MAX_ENTRIES = 40;

export const EMPTY_LOG: LogState = {
  version: -1,
  entries: [],
  scoutedTop: null,
  lastPlay: null,
  eliminationOrder: [],
};

/** Fold one view's `recentEvents` into the running log. */
export function reduceLog(previous: LogState, view: PlayerView): LogState {
  let entries = previous.entries;
  let scoutedTop = previous.scoutedTop;
  let lastPlay = previous.lastPlay;
  let eliminationOrder = previous.eliminationOrder;

  view.recentEvents.forEach((event, index) => {
    const text = describeEvent(event, view);
    if (text) entries = [...entries, { id: `${view.version}-${index}`, text }];

    switch (event.type) {
      case "CARDS_SCOUTED":
        if (event.cards.length > 0) scoutedTop = event.cards;
        break;
      // Anything that changes the top of the deck invalidates the peek.
      case "CARD_DRAWN":
      case "BLAST_DRAWN":
      case "DECK_SHUFFLED":
      case "BLAST_PLACED":
      case "GAME_FINISHED":
        scoutedTop = null;
        break;
      case "CARD_PLAYED":
      case "NULLIFY_PLAYED":
        lastPlay = text;
        break;
      case "PLAY_CANCELLED":
      case "PLAY_RESOLVED":
        lastPlay = null;
        break;
      case "PLAYER_ELIMINATED":
        if (!eliminationOrder.includes(event.playerId)) {
          eliminationOrder = [...eliminationOrder, event.playerId];
        }
        break;
      default:
        break;
    }
  });

  if (entries.length > MAX_ENTRIES) entries = entries.slice(-MAX_ENTRIES);
  return { version: view.version, entries, scoutedTop, lastPlay, eliminationOrder };
}
