"use client";

import { Button } from "@/components/button";
import { type PlayerView } from "@/game/types";
import { useGameAction } from "@/hooks/use-game-action";
import { leaveGameAction } from "./actions";

export interface WaitingRoomProps {
  readonly gameId: string;
  readonly code: string;
  readonly hostId: string;
  readonly view: PlayerView;
  readonly applyView: (next: PlayerView) => void;
  readonly minPlayers: number;
  readonly maxPlayers: number;
  /** Absolute invite URL, built on the server from NEXT_PUBLIC_APP_URL. */
  readonly inviteUrl: string;
}

export function WaitingRoom(props: WaitingRoomProps) {
  const { gameId, code, hostId, view, applyView, minPlayers, maxPlayers, inviteUrl } = props;
  const isHost = view.viewerId === hostId;
  const enough = view.players.length >= minPlayers;
  const { submit, pending, error } = useGameAction(gameId, view, applyView);

  return (
    <section className="flex w-full max-w-md flex-col items-center gap-8 text-center">
      <header className="flex flex-col gap-2">
        <p className="text-muted text-xs font-semibold tracking-[0.3em] uppercase">Join code</p>
        <p
          className="font-mono text-4xl font-bold tracking-[0.3em] sm:text-5xl"
          aria-label="Join code"
        >
          {code}
        </p>
        <p className="text-muted text-sm break-all">{inviteUrl}</p>
      </header>

      <ul className="flex w-full flex-col gap-2" aria-label="Players">
        {view.players.map((player) => (
          <li
            key={player.id}
            className="border-muted/30 bg-surface flex items-center justify-between rounded-xl border px-4 py-3"
          >
            <span className="font-semibold">
              {player.name}
              {player.id === view.viewerId && <span className="text-muted"> (you)</span>}
            </span>
            {player.id === hostId && (
              <span className="text-accent text-xs font-semibold tracking-wider uppercase">
                Host
              </span>
            )}
          </li>
        ))}
        {Array.from({ length: Math.max(0, minPlayers - view.players.length) }, (_, i) => (
          <li
            key={`empty-${i}`}
            className="border-muted/20 text-muted rounded-xl border border-dashed px-4 py-3 text-sm"
          >
            Waiting for a player…
          </li>
        ))}
      </ul>

      <p className="text-muted text-sm">
        {view.players.length} of {maxPlayers} seats filled · needs {minPlayers} to start
      </p>

      {isHost ? (
        <div className="flex w-full max-w-xs flex-col gap-3">
          <Button onClick={() => void submit({ type: "START_GAME" })} disabled={!enough || pending}>
            {pending ? "Starting…" : "Start game"}
          </Button>
          {error && (
            <p role="alert" className="text-danger text-sm">
              {error.message}
            </p>
          )}
        </div>
      ) : (
        <form action={leaveGameAction} className="flex w-full max-w-xs flex-col gap-3">
          <input type="hidden" name="gameId" value={gameId} />
          <p className="text-muted text-sm">Waiting for the host to start…</p>
          <Button type="submit" variant="ghost">
            Leave
          </Button>
        </form>
      )}
    </section>
  );
}
