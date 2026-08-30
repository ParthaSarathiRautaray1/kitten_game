import {
  CREATURE_SPECIES,
  NON_CREATURE_KINDS,
  type Card,
  type CardId,
  type CreatureCard,
  type CreatureSpecies,
  type NonCreatureKind,
  type StandardCard,
} from "../types/card";

/**
 * Card ids are deterministic and human-readable so logs and tests are easy
 * to follow:
 *
 *   SKIP-1, SKIP-2, …          standard cards
 *   CREATURE-EMBER_FOX-1, …    creatures
 *
 * Ids are unique within one game; the deck builder allocates the indices.
 */

export function standardCardId(kind: NonCreatureKind, index: number): CardId {
  return `${kind}-${index}`;
}

export function creatureCardId(species: CreatureSpecies, index: number): CardId {
  return `CREATURE-${species}-${index}`;
}

export function createStandardCard(kind: NonCreatureKind, index: number): StandardCard {
  assertIndex(index);
  return { id: standardCardId(kind, index), kind };
}

export function createCreatureCard(species: CreatureSpecies, index: number): CreatureCard {
  assertIndex(index);
  return { id: creatureCardId(species, index), kind: "CREATURE", species };
}

/** `count` standard cards of one kind, indexed 1..count. */
export function createStandardCards(kind: NonCreatureKind, count: number): StandardCard[] {
  return Array.from({ length: count }, (_, i) => createStandardCard(kind, i + 1));
}

/** `perSpecies` creatures of each given species, indexed 1..perSpecies. */
export function createCreatureCards(
  perSpecies: number,
  species: readonly CreatureSpecies[] = CREATURE_SPECIES,
): CreatureCard[] {
  return species.flatMap((s) =>
    Array.from({ length: perSpecies }, (_, i) => createCreatureCard(s, i + 1)),
  );
}

/** Parse an id back into its parts. Returns null for malformed ids. */
export function parseCardId(
  id: CardId,
):
  | { kind: NonCreatureKind; index: number }
  | { kind: "CREATURE"; species: CreatureSpecies; index: number }
  | null {
  const parts = id.split("-");
  if (parts.length === 3 && parts[0] === "CREATURE") {
    const species = parts[1] as CreatureSpecies;
    const index = Number(parts[2]);
    if (!CREATURE_SPECIES.includes(species) || !Number.isInteger(index) || index < 1) return null;
    return { kind: "CREATURE", species, index };
  }
  if (parts.length === 2) {
    const kind = parts[0] as NonCreatureKind;
    const index = Number(parts[1]);
    if (!NON_CREATURE_KINDS.includes(kind) || !Number.isInteger(index) || index < 1) return null;
    return { kind, index };
  }
  return null;
}

/** True when every card id in the list is distinct. */
export function haveUniqueIds(cards: readonly Card[]): boolean {
  return new Set(cards.map((c) => c.id)).size === cards.length;
}

function assertIndex(index: number): void {
  if (!Number.isInteger(index) || index < 1) {
    throw new RangeError(`Card index must be a positive integer, got ${index}`);
  }
}
