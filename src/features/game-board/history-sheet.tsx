"use client";

import { Sheet } from "@/components/sheet";
import { type LogEntry } from "./log-model";

export interface HistorySheetProps {
  readonly entries: readonly LogEntry[];
  readonly open: boolean;
  readonly onClose: () => void;
}

/** The full table-talk log the board only shows the tail of, newest first. */
export function HistorySheet({ entries, open, onClose }: HistorySheetProps) {
  return (
    <Sheet title="History" open={open} onClose={onClose}>
      {entries.length === 0 ? (
        <p className="text-muted text-sm">Nothing has happened yet.</p>
      ) : (
        <ol className="flex flex-col gap-1 text-sm">
          {[...entries].reverse().map((entry, index) => (
            <li key={entry.id} className={index === 0 ? "font-semibold" : "text-muted"}>
              {entry.text}
            </li>
          ))}
        </ol>
      )}
    </Sheet>
  );
}
