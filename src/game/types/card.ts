/** Every kind of card in Blast Deck. Names are original to this project. */
export const CARD_KINDS = [
  "BLAST",
  "SHIELD",
  "SKIP",
  "STRIKE",
  "REBOUND",
  "MIX",
  "SCOUT",
  "TRADE",
  "NULLIFY",
  "CREATURE",
] as const;

export type CardKind = (typeof CARD_KINDS)[number];

/** Creature species. Two matching creatures form a pair. */
export const CREATURE_SPECIES = [
  "EMBER_FOX",
  "STORM_OWL",
  "MUD_TOAD",
  "FROST_HARE",
  "THUNDER_YAK",
] as const;

export type CreatureSpecies = (typeof CREATURE_SPECIES)[number];

/** Unique id of a physical card instance within one game (e.g. "SKIP-2"). */
export type CardId = string;

export type NonCreatureKind = Exclude<CardKind, "CREATURE">;

/** Every kind except CREATURE, as a tuple (for Zod enums). */
export const NON_CREATURE_KINDS = [
  "BLAST",
  "SHIELD",
  "SKIP",
  "STRIKE",
  "REBOUND",
  "MIX",
  "SCOUT",
  "TRADE",
  "NULLIFY",
] as const satisfies readonly NonCreatureKind[];

export interface StandardCard {
  readonly id: CardId;
  readonly kind: NonCreatureKind;
}

export interface CreatureCard {
  readonly id: CardId;
  readonly kind: "CREATURE";
  readonly species: CreatureSpecies;
}

export type Card = StandardCard | CreatureCard;
