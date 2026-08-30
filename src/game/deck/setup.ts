import { createCreatureCards, createStandardCards } from "../cards/factory";
import { type FixedCountKind, type RuleConfig } from "../rules/config";
import { blastCount, spareShieldCount, validateRules } from "../rules/composition";
import { type Card } from "../types/card";
import { type Rng } from "./rng";
import { shuffle } from "./shuffle";

export interface InitialSetup {
  /** One hand per seat, in seat order. Each includes the starting Shield(s). */
  readonly hands: readonly (readonly Card[])[];
  /** The shuffled draw pile, containing all Blasts and spare Shields. */
  readonly deck: readonly Card[];
}

/**
 * Build the full card set and deal a new game, following the rulebook:
 *
 * 1. Shuffle every card except Blasts and Shields.
 * 2. Deal `initialHandSize` cards to each player.
 * 3. Give each player their starting Shield(s).
 * 4. Put the remaining pool, the spare Shields and `players − 1` Blasts
 *    together and shuffle — that is the deck.
 *
 * Deterministic for a given `rng`, so a game can be replayed from its seed.
 */
export function dealInitialSetup(rules: RuleConfig, playerCount: number, rng: Rng): InitialSetup {
  const problems = validateRules(rules, playerCount);
  if (problems.length > 0) {
    throw new Error(`Cannot deal game: ${problems.join("; ")}`);
  }

  const pool = shuffle(createDealablePool(rules), rng);
  const hands: Card[][] = [];
  let cursor = 0;
  for (let seat = 0; seat < playerCount; seat++) {
    hands.push(pool.slice(cursor, cursor + rules.initialHandSize));
    cursor += rules.initialHandSize;
  }
  const remainingPool = pool.slice(cursor);

  const dealtShieldCount = playerCount * rules.initialShieldsPerPlayer;
  const spareShields = spareShieldCount(rules, playerCount);
  const shields = createStandardCards("SHIELD", dealtShieldCount + spareShields);
  hands.forEach((hand, seat) => {
    const from = seat * rules.initialShieldsPerPlayer;
    hand.push(...shields.slice(from, from + rules.initialShieldsPerPlayer));
  });

  const blasts = createStandardCards("BLAST", blastCount(rules, playerCount));
  const deck = shuffle([...remainingPool, ...shields.slice(dealtShieldCount), ...blasts], rng);

  return { hands, deck };
}

/** Every card that can be dealt into an opening hand (no Blasts, no Shields). */
export function createDealablePool(rules: RuleConfig): Card[] {
  const kinds = Object.keys(rules.deckCounts) as FixedCountKind[];
  const standard = kinds.flatMap((kind) => createStandardCards(kind, rules.deckCounts[kind]));
  const creatures = createCreatureCards(rules.creaturesPerSpecies, rules.creatureSpecies);
  return [...standard, ...creatures];
}
