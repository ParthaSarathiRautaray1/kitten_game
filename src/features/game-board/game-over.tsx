import Link from "next/link";
import { Button } from "@/components/button";
import { type PlayerId, type PlayerView } from "@/game/types";
import { placeLabel, standings } from "./board-model";

export interface GameOverProps {
  readonly view: PlayerView;
  /** Who went out, earliest first — from the event log. */
  readonly eliminationOrder: readonly PlayerId[];
  readonly onShowHistory: () => void;
}

/** Results screen: who won, how everyone placed, and the way back out. */
export function GameOver({ view, eliminationOrder, onShowHistory }: GameOverProps) {
  const rows = standings(view, eliminationOrder);
  const viewerWon = view.winnerId === view.viewerId;

  return (
    <section className="flex w-full flex-col items-center gap-5">
      <p aria-hidden="true" className="text-5xl">
        {viewerWon ? "🏆" : "💥"}
      </p>
      <p className="text-muted text-center text-sm">
        {viewerWon
          ? "Last one standing. Nothing in that deck could touch you."
          : "You didn’t make it to the end — but there’s always another deck."}
      </p>

      <ol aria-label="Final standings" className="flex w-full max-w-sm flex-col gap-2">
        {rows.map((row) => {
          const isViewer = row.player.id === view.viewerId;
          return (
            <li
              key={row.player.id}
              className={`flex items-center gap-3 rounded-xl border px-4 py-3 ${
                row.won ? "border-accent bg-surface" : "border-muted/30 bg-surface/60"
              }`}
            >
              <span className="text-muted w-8 shrink-0 text-sm font-semibold">
                {placeLabel(row.place)}
              </span>
              <span className={`flex-1 font-semibold ${isViewer ? "text-accent" : ""}`}>
                {isViewer ? "You" : row.player.name}
              </span>
              <span className="text-muted text-xs tracking-wider uppercase">
                {row.won ? "Winner" : "Out"}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap justify-center gap-3">
        <Link
          href="/"
          className="btn bg-accent text-background inline-flex items-center rounded-xl px-6 py-3 font-semibold"
        >
          Back to the lobby
        </Link>
        <Button variant="secondary" onClick={onShowHistory}>
          How it played out
        </Button>
      </div>
    </section>
  );
}
