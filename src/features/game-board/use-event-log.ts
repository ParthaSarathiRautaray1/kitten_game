"use client";

import { useState } from "react";
import { type PlayerView } from "@/game/types";
import { EMPTY_LOG, type EventLog, type LogState, reduceLog } from "./log-model";

export { type EventLog, type LogEntry } from "./log-model";

/**
 * Accumulates `view.recentEvents` across versions into the table-talk log.
 * New versions are folded in during render (React's "adjust state when a prop
 * changes" pattern) so the log never lags the view by a frame.
 */
export function useEventLog(view: PlayerView): EventLog {
  const [log, setLog] = useState<LogState>(() => reduceLog(EMPTY_LOG, view));
  if (view.version > log.version) {
    const next = reduceLog(log, view);
    setLog(next);
    return next;
  }
  return log;
}
