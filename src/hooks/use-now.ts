"use client";

import { useSyncExternalStore } from "react";

const TICK_MS = 250;

function subscribe(onTick: () => void): () => void {
  const id = setInterval(onTick, TICK_MS);
  return () => clearInterval(id);
}

/** Quantised so repeated snapshot reads within one tick are identical. */
function getSnapshot(): number {
  return Math.floor(Date.now() / TICK_MS) * TICK_MS;
}

function getServerSnapshot(): null {
  return null;
}

/**
 * The current time, refreshed a few times a second. `null` during server
 * rendering and hydration so countdowns never produce a hydration mismatch.
 * Only mount consumers while there is a deadline to show.
 */
export function useNow(): number | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
