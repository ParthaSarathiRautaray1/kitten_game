"use client";

import { useEffect, useState } from "react";
import { type PlayerView } from "@/game/types";

export type ConnectionStatus = "connecting" | "live" | "reconnecting";

export interface GameViewState {
  readonly view: PlayerView;
  readonly status: ConnectionStatus;
  /** Replace the view locally, e.g. with the response to your own action. */
  readonly applyView: (next: PlayerView) => void;
}

/**
 * Keeps a `PlayerView` fresh over the `/events` SSE stream. Starts from the
 * server-rendered view so there is no empty state, ignores stale versions,
 * and lets the browser's EventSource handle reconnection.
 */
export function useGameView(gameId: string, initial: PlayerView): GameViewState {
  const [view, setView] = useState(initial);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");

  useEffect(() => {
    const source = new EventSource(`/api/games/${gameId}/events`);
    source.addEventListener("view", (message) => {
      try {
        const { view: next } = JSON.parse((message as MessageEvent<string>).data) as {
          view: PlayerView;
        };
        setView((current) => (next.version > current.version ? next : current));
      } catch (error) {
        console.error("bad view message", error);
      }
    });
    source.onopen = () => setStatus("live");
    source.onerror = () => setStatus("reconnecting");
    return () => source.close();
  }, [gameId]);

  return {
    view,
    status,
    applyView: (next) => setView((current) => (next.version > current.version ? next : current)),
  };
}
