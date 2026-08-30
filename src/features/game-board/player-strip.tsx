import { type PlayerView } from "@/game/types";

export interface PlayerStripProps {
  readonly view: PlayerView;
}

/** Every seat in turn order: who is up, how many cards they hold, who is out. */
export function PlayerStrip({ view }: PlayerStripProps) {
  return (
    <ol aria-label="Players" className="flex flex-wrap justify-center gap-2">
      {view.players.map((player) => {
        const current = view.phase === "PLAYING" && player.id === view.currentPlayerId;
        const out = player.status === "ELIMINATED";
        const winner = player.id === view.winnerId;
        return (
          <li
            key={player.id}
            aria-current={current ? "true" : undefined}
            className={`flex min-w-[5.5rem] flex-col items-center rounded-xl border px-3 py-2 text-sm transition ${
              current
                ? "border-accent bg-surface shadow-[0_0_0_1px_var(--accent)]"
                : "border-muted/30 bg-surface/60"
            } ${out ? "opacity-50" : ""}`}
          >
            <span className={`font-semibold ${out ? "line-through" : ""}`}>
              {winner && (
                <span aria-label="Winner" className="mr-1">
                  🏆
                </span>
              )}
              {player.id === view.viewerId ? "You" : player.name}
            </span>
            <span className="text-muted text-xs">
              {out ? "out" : `${player.handSize} ${player.handSize === 1 ? "card" : "cards"}`}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
