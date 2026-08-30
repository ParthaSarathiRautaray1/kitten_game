"use client";

import { WaitingRoom } from "@/features/lobby/waiting-room";
import { type PlayerView } from "@/game/types";
import { useGameView } from "@/hooks/use-game-view";
import { GameBoard } from "./game-board";

export interface GameRoomProps {
  readonly gameId: string;
  readonly code: string;
  readonly hostId: string;
  readonly initialView: PlayerView;
  readonly minPlayers: number;
  readonly maxPlayers: number;
  readonly inviteUrl: string;
}

/**
 * The live table. Subscribes once and swaps between the waiting room and
 * the board as the game's phase changes — no page reloads.
 */
export function GameRoom(props: GameRoomProps) {
  const { view, status, applyView } = useGameView(props.gameId, props.initialView);

  return (
    <>
      {view.phase === "WAITING" ? (
        <WaitingRoom
          gameId={props.gameId}
          code={props.code}
          hostId={props.hostId}
          view={view}
          applyView={applyView}
          minPlayers={props.minPlayers}
          maxPlayers={props.maxPlayers}
          inviteUrl={props.inviteUrl}
        />
      ) : (
        <GameBoard gameId={props.gameId} view={view} status={status} applyView={applyView} />
      )}
      <p className="text-muted mt-6 text-xs" aria-live="polite">
        {status === "live"
          ? "● Live"
          : status === "connecting"
            ? "○ Connecting…"
            : "○ Reconnecting…"}
      </p>
    </>
  );
}
