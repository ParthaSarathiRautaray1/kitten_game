import { type NoticeTone } from "@/components/notice";
import { type PlayerView } from "@/game/types";
import { type ConnectionStatus } from "@/hooks/use-game-view";
import { headline, playerName, viewerIsAlive } from "./board-model";
import { type LogEntry } from "./log-model";

/*
 * Pure rules for "what is the board's connection doing" and "what should a
 * screen reader hear". Kept out of the components so both are testable.
 */

export interface BoardNotice {
  readonly tone: NoticeTone;
  readonly text: string;
}

/**
 * A banner for a degraded connection, or `null` while everything is fine.
 * The first connect is silent: the server-rendered view is already accurate.
 */
export function connectionNotice(status: ConnectionStatus): BoardNotice | null {
  switch (status) {
    case "reconnecting":
      return { tone: "WARN", text: "Connection lost. Reconnecting to the table…" };
    case "connecting":
    case "live":
      return null;
  }
}

/**
 * True when the board must not accept input: the stream is down (so the
 * version we hold may be stale), the game is over, or the viewer is out.
 */
export function boardLocked(status: ConnectionStatus, view: PlayerView): boolean {
  if (status === "reconnecting") return true;
  if (view.phase !== "PLAYING") return true;
  return !viewerIsAlive(view);
}

/** What the viewer is being asked to do, as one spoken sentence. */
function promptAsk(view: PlayerView): string {
  if (view.phase === "FINISHED") return headline(view);
  switch (view.prompt.kind) {
    case "YOUR_TURN":
      return "Your turn";
    case "MAY_NULLIFY":
      return "You may play Nullify";
    case "CHOOSE_CARD_TO_GIVE":
      return `Choose a card to give ${playerName(view, view.prompt.toPlayerId)}`;
    case "PLACE_BLAST":
      return "Put the Blast back into the deck";
    case "NONE":
      return "";
  }
}

function sentence(text: string): string {
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

/**
 * The polite live-region text: the newest thing that happened, then whatever
 * the board is waiting on. Empty when there is nothing to say.
 */
export function announcement(view: PlayerView, latest: LogEntry | null): string {
  const parts: string[] = [];
  if (latest) parts.push(sentence(latest.text));
  const ask = promptAsk(view);
  // "Your turn. Your turn." — the event and the prompt often say the same thing.
  if (ask && !parts.includes(sentence(ask))) parts.push(sentence(ask));
  return parts.join(" ");
}
