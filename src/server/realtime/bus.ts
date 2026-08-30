import { type GameEvent, type GameState } from "@/game/types";

/** What a committed transition looks like on the wire between server parts. */
export interface GameUpdate {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
}

export type Unsubscribe = () => void;

/**
 * Fan-out of game updates to live connections. The local implementation is
 * a Map of listeners — correct for one Node process (`next dev`, a single
 * container). Multi-instance deployments swap in a Redis/Postgres-backed bus
 * with the same interface; the SSE stream also polls, so nothing breaks in
 * the meantime, it just gets slower.
 */
export interface GameBus {
  subscribe(gameId: string, listener: (update: GameUpdate) => void): Unsubscribe;
  publish(gameId: string, update: GameUpdate): void;
  /** Number of live listeners for a game (diagnostics / tests). */
  listenerCount(gameId: string): number;
}

export function createLocalBus(): GameBus {
  const listeners = new Map<string, Set<(update: GameUpdate) => void>>();

  return {
    subscribe(gameId, listener) {
      let set = listeners.get(gameId);
      if (!set) {
        set = new Set();
        listeners.set(gameId, set);
      }
      set.add(listener);
      return () => {
        set.delete(listener);
        if (set.size === 0) listeners.delete(gameId);
      };
    },

    publish(gameId, update) {
      const set = listeners.get(gameId);
      if (!set) return;
      for (const listener of [...set]) {
        try {
          listener(update);
        } catch (error) {
          // One broken connection must never block the others.
          console.error("game bus listener failed", error);
        }
      }
    },

    listenerCount(gameId) {
      return listeners.get(gameId)?.size ?? 0;
    },
  };
}
