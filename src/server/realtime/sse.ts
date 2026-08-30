import { toPlayerView } from "@/game/engine";
import { type PlayerView } from "@/game/types";
import { type GameSummary, type ServiceUser } from "../games/service";
import { type GameBus } from "./bus";

/** One message on the `/events` stream. */
export interface ViewMessage {
  readonly view: PlayerView;
}

export interface ViewStreamDeps {
  readonly gameId: string;
  readonly user: ServiceUser;
  readonly bus: GameBus;
  /** Loads the caller's current view (used for the first message and the poll fallback). */
  readonly loadView: () => Promise<GameSummary>;
  /** Fires an overdue timeout, if any. Called on each poll tick; may be a no-op. */
  readonly sweep?: () => Promise<unknown>;
  readonly signal: AbortSignal;
  readonly heartbeatMs?: number;
  readonly pollMs?: number;
}

export const SSE_HEADERS = {
  "content-type": "text/event-stream; charset=utf-8",
  "cache-control": "no-cache, no-transform",
  connection: "keep-alive",
  "x-accel-buffering": "no",
} as const;

const encoder = new TextEncoder();

export function formatSse(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

/**
 * A Server-Sent Events stream of the caller's `PlayerView`.
 *
 * 1. Sends the current view immediately.
 * 2. Pushes a new view for every bus update (redacted per viewer, with the
 *    events that caused it).
 * 3. Heartbeats so proxies keep the connection open.
 * 4. Polls the database as a fallback (other instances, missed bus messages)
 *    and sweeps overdue deadlines while it is at it, so timers still fire
 *    when no long-lived scheduler process exists.
 *
 * Everything is torn down when `signal` aborts (client disconnected).
 */
export function createViewStream(deps: ViewStreamDeps): ReadableStream<Uint8Array> {
  const heartbeatMs = deps.heartbeatMs ?? 15_000;
  const pollMs = deps.pollMs ?? 5_000;
  let lastVersion = -1;
  let closed = false;

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (text: string): void => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          closed = true;
        }
      };
      const sendView = (view: PlayerView): void => {
        if (view.version <= lastVersion) return;
        lastVersion = view.version;
        send(formatSse("view", { view } satisfies ViewMessage));
      };

      const unsubscribe = deps.bus.subscribe(deps.gameId, ({ state, events }) => {
        sendView(toPlayerView(state, deps.user.id, events));
      });
      const heartbeat = setInterval(() => send(": ping\n\n"), heartbeatMs);
      const poll = setInterval(() => {
        void (async () => {
          try {
            await deps.sweep?.();
            const { view } = await deps.loadView();
            sendView(view);
          } catch (error) {
            console.error(`view poll failed for game ${deps.gameId}`, error);
          }
        })();
      }, pollMs);

      const close = (): void => {
        if (closed) return;
        closed = true;
        unsubscribe();
        clearInterval(heartbeat);
        clearInterval(poll);
        try {
          controller.close();
        } catch {
          // Already closed by the runtime.
        }
      };
      deps.signal.addEventListener("abort", close, { once: true });
      if (deps.signal.aborted) {
        close();
        return;
      }

      try {
        const { view } = await deps.loadView();
        sendView(view);
      } catch (error) {
        send(formatSse("error", { message: (error as Error).message }));
        close();
      }
    },
    cancel() {
      closed = true;
    },
  });
}
