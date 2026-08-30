import { createRng, type Rng } from "@/game/deck";

/**
 * One generator per applied action.
 *
 * Re-seeding from the bare game seed on every request would replay the same
 * random sequence each time (every Mix would shuffle identically). Mixing in
 * the version the action is applied against gives each step its own stream
 * while keeping the whole game reproducible from `(seed, action log)`.
 */
export function rngForAction(seed: string, version: number): Rng {
  return createRng(`${seed}:${version}`);
}
