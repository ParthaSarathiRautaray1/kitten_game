"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/button";
import { CardTile } from "@/components/card-tile";
import { Countdown } from "@/components/countdown";
import { Notice } from "@/components/notice";
import { type Card, type CardId, type PlayerView } from "@/game/types";
import { useGameAction } from "@/hooks/use-game-action";
import { type ConnectionStatus } from "@/hooks/use-game-view";
import { handMode, headline, resolveSelection, toggleSelection } from "./board-model";
import { GameOver } from "./game-over";
import { Hand } from "./hand";
import { HistorySheet } from "./history-sheet";
import { PlayerStrip } from "./player-strip";
import { announcement, boardLocked, connectionNotice } from "./presence";
import { PromptPanel } from "./prompt-panel";
import { RulesSheet } from "./rules-sheet";
import { useEventLog } from "./use-event-log";

export interface GameBoardProps {
  readonly gameId: string;
  readonly view: PlayerView;
  /** Health of the SSE stream; a broken stream locks the board. */
  readonly status: ConnectionStatus;
  readonly applyView: (next: PlayerView) => void;
}

interface Selection {
  /** Selections only make sense against the version they were made on. */
  readonly version: number;
  readonly ids: readonly CardId[];
}

const LOG_LINES = 8;

/** Which reference panel, if any, is covering the board. */
type OpenSheet = "NONE" | "RULES" | "HISTORY";

/**
 * The live table for a running or finished game. Everything the viewer may
 * do comes from `view.prompt`; everything they see comes from `view`.
 */
export function GameBoard({ gameId, view, status, applyView }: GameBoardProps) {
  const { submit, pending, error, clearError } = useGameAction(gameId, view, applyView);
  const [selection, setSelection] = useState<Selection>({ version: view.version, ids: [] });
  const [sheet, setSheet] = useState<OpenSheet>("NONE");
  const selectedIds = selection.version === view.version ? selection.ids : [];
  const mode = handMode(view.prompt);
  const log = useEventLog(view);
  const notice = connectionNotice(status);
  const locked = boardLocked(status, view);
  const busy = pending || locked;
  const closeSheet = useCallback(() => setSheet("NONE"), []);

  const select = (ids: readonly CardId[]) => setSelection({ version: view.version, ids });
  const clearSelection = () => select([]);

  const onTapCard = (card: Card) => {
    if (locked) return;
    clearError();
    switch (mode) {
      case "PLAY":
        select(toggleSelection(view.hand, selectedIds, card.id));
        break;
      case "GIVE":
        select(selectedIds[0] === card.id ? [] : [card.id]);
        break;
      case "NULLIFY":
        if (card.kind === "NULLIFY") void submit({ type: "PLAY_NULLIFY", cardId: card.id });
        break;
      case "LOCKED":
        break;
    }
  };

  const finished = view.phase === "FINISHED";
  const direction = view.turnDirection === 1 ? "↻ clockwise" : "↺ counter-clockwise";

  return (
    <section className="flex w-full max-w-2xl flex-col items-center gap-5">
      <header className="flex flex-col items-center gap-1 text-center">
        <p className="text-accent text-xs font-semibold tracking-[0.3em] uppercase">
          {finished ? "Game over" : "In progress"}
        </p>
        <h1 className="text-3xl font-bold">{headline(view)}</h1>
        {!finished && (
          <p className="text-muted flex items-center gap-2 text-sm">
            <span>{direction}</span>
            {view.currentPlayerId !== view.viewerId && (
              <Countdown deadlineAt={view.turnDeadlineAt} />
            )}
          </p>
        )}
        <div className="flex gap-1">
          <Button variant="ghost" className="px-3 py-2 text-sm" onClick={() => setSheet("RULES")}>
            Card reference
          </Button>
          <Button variant="ghost" className="px-3 py-2 text-sm" onClick={() => setSheet("HISTORY")}>
            History
          </Button>
        </div>
      </header>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      <p className="sr-only" aria-live="polite">
        {announcement(view, log.entries.at(-1) ?? null)}
      </p>

      <PlayerStrip view={view} />

      <div className="flex items-end justify-center gap-6" aria-label="Table">
        <figure className="flex flex-col items-center gap-1">
          <CardTile size="sm" badge={`${view.deckSize}`} />
          <figcaption className="text-muted text-xs">Deck · {view.deckSize}</figcaption>
        </figure>
        <figure className="flex flex-col items-center gap-1">
          {view.discardTop ? (
            <CardTile size="sm" card={view.discardTop} />
          ) : (
            <div
              className="border-muted/30 flex h-24 w-16 items-center justify-center rounded-xl border-2 border-dashed"
              aria-label="Empty discard pile"
            />
          )}
          <figcaption className="text-muted text-xs">Discard</figcaption>
        </figure>
      </div>

      {finished ? (
        <GameOver
          view={view}
          eliminationOrder={log.eliminationOrder}
          onShowHistory={() => setSheet("HISTORY")}
        />
      ) : (
        <PromptPanel
          view={view}
          selection={mode === "PLAY" ? resolveSelection(view.hand, selectedIds) : { kind: "NONE" }}
          selectedIds={selectedIds}
          pending={busy}
          lastPlay={log.lastPlay}
          scoutedTop={log.scoutedTop}
          submit={submit}
          clearSelection={clearSelection}
        />
      )}

      {error && (
        <p role="alert" className="text-danger text-sm">
          {error.message}
        </p>
      )}

      {!finished && (
        <Hand
          cards={view.hand}
          mode={mode}
          selectedIds={selectedIds}
          busy={busy}
          onTap={onTapCard}
        />
      )}

      {log.entries.length > 0 && (
        <section aria-label="Recent events" className="w-full">
          <h2 className="text-muted mb-1 px-1 text-xs font-semibold tracking-[0.3em] uppercase">
            Table talk
          </h2>
          <ol className="text-muted flex flex-col gap-0.5 px-1 text-sm">
            {log.entries
              .slice(-LOG_LINES)
              .reverse()
              .map((entry, index) => (
                <li key={entry.id} className={index === 0 ? "text-foreground" : ""}>
                  {entry.text}
                </li>
              ))}
          </ol>
        </section>
      )}

      <RulesSheet open={sheet === "RULES"} onClose={closeSheet} />
      <HistorySheet entries={log.entries} open={sheet === "HISTORY"} onClose={closeSheet} />
    </section>
  );
}
