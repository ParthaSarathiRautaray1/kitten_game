"use client";

import { useState } from "react";
import { type Card, type PlayerView } from "@/game/types";
import { describeEvent } from "./board-model";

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
}

interface LogState extends EventLog {
  readonly version: number;
}

const MAX_ENTRIES = 40;

function reduceLog(previous: LogState, view: PlayerView): LogState {
  let entries = previous.entries;
  let scoutedTop = previous.scoutedTop;
  let lastPlay = previous.lastPlay;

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
      default:
        break;
    }
  });

  if (entries.length > MAX_ENTRIES) entries = entries.slice(-MAX_ENTRIES);
  return { version: view.version, entries, scoutedTop, lastPlay };
}

const EMPTY: LogState = { version: -1, entries: [], scoutedTop: null, lastPlay: null };

/**
 * Accumulates `view.recentEvents` across versions into a short table-talk
 * log. New versions are folded in during render (React's "adjust state when
 * a prop changes" pattern) so the log never lags the view by a frame.
 */
export function useEventLog(view: PlayerView): EventLog {
  const [log, setLog] = useState<LogState>(() => reduceLog(EMPTY, view));
  if (view.version > log.version) {
    const next = reduceLog(log, view);
    setLog(next);
    return next;
  }
  return log;
}
