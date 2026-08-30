"use client";

import { useCallback, useState } from "react";
import { type PlayerView } from "@/game/types";

/** The part of the action the UI decides; the hook fills in the envelope. */
export type ActionInput =
  | { type: "START_GAME" }
  | { type: "DRAW_CARD" }
  | { type: "PLAY_CARD"; cardId: string; targetPlayerId?: string }
  | { type: "PLAY_PAIR"; cardIds: [string, string]; targetPlayerId: string }
  | { type: "PLAY_NULLIFY"; cardId: string }
  | { type: "PASS_REACTION" }
  | { type: "GIVE_CARD"; cardId: string }
  | { type: "PLACE_BLAST"; position: number };

export interface ActionError {
  readonly code: string;
  readonly message: string;
}

export interface GameActionState {
  readonly submit: (input: ActionInput) => Promise<PlayerView | null>;
  readonly pending: boolean;
  readonly error: ActionError | null;
  readonly clearError: () => void;
}

/**
 * Sends actions to `POST /api/games/:id/actions` with a fresh `actionId` and
 * the version the UI is looking at. On success the returned view is applied
 * immediately (the SSE stream will echo it; stale versions are ignored).
 */
export function useGameAction(
  gameId: string,
  view: PlayerView,
  applyView: (next: PlayerView) => void,
): GameActionState {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ActionError | null>(null);

  const submit = useCallback(
    async (input: ActionInput): Promise<PlayerView | null> => {
      setPending(true);
      setError(null);
      try {
        const response = await fetch(`/api/games/${gameId}/actions`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            ...input,
            actionId: crypto.randomUUID(),
            playerId: view.viewerId,
            expectedVersion: view.version,
          }),
        });
        const body = (await response.json()) as { view: PlayerView } | { error: ActionError };
        if (!response.ok || "error" in body) {
          setError(
            "error" in body
              ? body.error
              : { code: "HTTP_" + response.status, message: "Request failed" },
          );
          return null;
        }
        applyView(body.view);
        return body.view;
      } catch (cause) {
        setError({ code: "NETWORK", message: (cause as Error).message });
        return null;
      } finally {
        setPending(false);
      }
    },
    [gameId, view.viewerId, view.version, applyView],
  );

  return { submit, pending, error, clearError: () => setError(null) };
}
