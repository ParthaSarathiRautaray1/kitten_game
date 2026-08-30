import { CARD_KINDS, CREATURE_SPECIES, type CardKind, type CreatureSpecies } from "../types/card";

/** Broad grouping used for UI colouring and rule checks. */
export type CardCategory = "HAZARD" | "DEFENSE" | "ACTION" | "REACTION" | "CREATURE";

/**
 * Static description of a card kind: how it is presented and how it behaves.
 * Everything here is original to Blast Deck.
 */
export interface CardDefinition {
  readonly kind: CardKind;
  readonly name: string;
  /** One-line rules text shown on the card. */
  readonly text: string;
  readonly category: CardCategory;
  /** Placeholder glyph until real artwork exists. */
  readonly glyph: string;
  /** Can a player choose to play it from hand on their turn? */
  readonly playable: boolean;
  /** Playing it ends the turn without drawing. */
  readonly endsTurn: boolean;
  /** Playing it requires choosing another player. */
  readonly requiresTarget: boolean;
  /** Can be played off-turn in response to another play. */
  readonly reaction: boolean;
  /** Can be cancelled by a Nullify. */
  readonly nullifiable: boolean;
}

export const CARD_DEFINITIONS: Readonly<Record<CardKind, CardDefinition>> = {
  BLAST: {
    kind: "BLAST",
    name: "Blast",
    text: "Draw it without a Shield and you are out of the game.",
    category: "HAZARD",
    glyph: "💥",
    playable: false,
    endsTurn: false,
    requiresTarget: false,
    reaction: false,
    nullifiable: false,
  },
  SHIELD: {
    kind: "SHIELD",
    name: "Shield",
    text: "Neutralise a Blast you drew, then secretly return it anywhere in the deck.",
    category: "DEFENSE",
    glyph: "🛡️",
    playable: false,
    endsTurn: false,
    requiresTarget: false,
    reaction: false,
    nullifiable: false,
  },
  SKIP: {
    kind: "SKIP",
    name: "Skip",
    text: "End your turn without drawing a card.",
    category: "ACTION",
    glyph: "⏭️",
    playable: true,
    endsTurn: true,
    requiresTarget: false,
    reaction: false,
    nullifiable: true,
  },
  STRIKE: {
    kind: "STRIKE",
    name: "Strike",
    text: "End your turn without drawing. The next player must take two turns.",
    category: "ACTION",
    glyph: "⚡",
    playable: true,
    endsTurn: true,
    requiresTarget: false,
    reaction: false,
    nullifiable: true,
  },
  REBOUND: {
    kind: "REBOUND",
    name: "Rebound",
    text: "Reverse the direction of play, then end your turn without drawing.",
    category: "ACTION",
    glyph: "🔄",
    playable: true,
    endsTurn: true,
    requiresTarget: false,
    reaction: false,
    nullifiable: true,
  },
  MIX: {
    kind: "MIX",
    name: "Mix",
    text: "Shuffle the deck.",
    category: "ACTION",
    glyph: "🌀",
    playable: true,
    endsTurn: false,
    requiresTarget: false,
    reaction: false,
    nullifiable: true,
  },
  SCOUT: {
    kind: "SCOUT",
    name: "Scout",
    text: "Privately look at the top three cards of the deck.",
    category: "ACTION",
    glyph: "🔭",
    playable: true,
    endsTurn: false,
    requiresTarget: false,
    reaction: false,
    nullifiable: true,
  },
  TRADE: {
    kind: "TRADE",
    name: "Trade",
    text: "Choose a player. They must give you a card of their choice.",
    category: "ACTION",
    glyph: "🤝",
    playable: true,
    endsTurn: false,
    requiresTarget: true,
    reaction: false,
    nullifiable: true,
  },
  NULLIFY: {
    kind: "NULLIFY",
    name: "Nullify",
    text: "Cancel the card that was just played. Can be played at any time.",
    category: "REACTION",
    glyph: "🚫",
    playable: false,
    endsTurn: false,
    requiresTarget: false,
    reaction: true,
    nullifiable: true,
  },
  CREATURE: {
    kind: "CREATURE",
    name: "Creature",
    text: "No effect alone. Play a matching pair to steal a random card from a player.",
    category: "CREATURE",
    glyph: "🐾",
    playable: false,
    endsTurn: false,
    requiresTarget: true,
    reaction: false,
    nullifiable: true,
  },
};

export interface CreatureDefinition {
  readonly species: CreatureSpecies;
  readonly name: string;
  readonly glyph: string;
  /** Flavour line shown on the card. */
  readonly flavour: string;
}

export const CREATURE_DEFINITIONS: Readonly<Record<CreatureSpecies, CreatureDefinition>> = {
  EMBER_FOX: {
    species: "EMBER_FOX",
    name: "Ember Fox",
    glyph: "🦊",
    flavour: "Warm paws, warmer temper.",
  },
  STORM_OWL: {
    species: "STORM_OWL",
    name: "Storm Owl",
    glyph: "🦉",
    flavour: "Sees the lightning before it strikes.",
  },
  MUD_TOAD: {
    species: "MUD_TOAD",
    name: "Mud Toad",
    glyph: "🐸",
    flavour: "Sits in the puddle. Owns the puddle.",
  },
  FROST_HARE: {
    species: "FROST_HARE",
    name: "Frost Hare",
    glyph: "🐇",
    flavour: "Gone before the snow settles.",
  },
  THUNDER_YAK: {
    species: "THUNDER_YAK",
    name: "Thunder Yak",
    glyph: "🐂",
    flavour: "Every step is a small earthquake.",
  },
};

export function getCardDefinition(kind: CardKind): CardDefinition {
  return CARD_DEFINITIONS[kind];
}

export function getCreatureDefinition(species: CreatureSpecies): CreatureDefinition {
  return CREATURE_DEFINITIONS[species];
}

/** All definitions in canonical order (matches `CARD_KINDS`). */
export function listCardDefinitions(): readonly CardDefinition[] {
  return CARD_KINDS.map((kind) => CARD_DEFINITIONS[kind]);
}

export function listCreatureDefinitions(): readonly CreatureDefinition[] {
  return CREATURE_SPECIES.map((species) => CREATURE_DEFINITIONS[species]);
}
