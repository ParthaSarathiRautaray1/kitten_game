/**
 * Deterministic pseudo-random number generator.
 *
 * The engine never calls `Math.random`. It receives an `Rng` so that:
 * - the server owns all randomness (clients can't predict or influence it),
 * - tests can replay exact scenarios from a seed,
 * - a game can be reproduced from its stored seed for auditing.
 *
 * Not cryptographically secure — the seed itself must come from a secure
 * source (see `createSeed`) and must never be revealed to players.
 */
export interface Rng {
  /** Uniform float in [0, 1). */
  next(): number;
  /** Uniform integer in [0, maxExclusive). Throws if maxExclusive < 1. */
  int(maxExclusive: number): number;
  /** Uniform pick from a non-empty array. Throws on an empty array. */
  pick<T>(items: readonly T[]): T;
}

/** Hash a string seed into a 32-bit state (FNV-1a with extra mixing). */
function hashSeed(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** mulberry32 — small, fast, good statistical quality for game purposes. */
export function createRng(seed: string): Rng {
  let state = hashSeed(seed);

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    int(maxExclusive) {
      if (!Number.isInteger(maxExclusive) || maxExclusive < 1) {
        throw new RangeError(`int() needs a positive integer bound, got ${maxExclusive}`);
      }
      return Math.floor(next() * maxExclusive);
    },
    pick(items) {
      if (items.length === 0) throw new RangeError("pick() needs a non-empty array");
      return items[Math.floor(next() * items.length)] as (typeof items)[number];
    },
  };
}

/**
 * A fresh, unpredictable seed for a new game. Uses the Web Crypto API,
 * available in Node 19+, browsers and edge runtimes.
 */
export function createSeed(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
