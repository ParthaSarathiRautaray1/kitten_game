import { type CreatureSpecies, type NonCreatureKind } from "../types/card";

/** Card kinds whose deck count is a fixed number regardless of player count. */
export type FixedCountKind = Exclude<NonCreatureKind, "BLAST" | "SHIELD">;

export interface TimerConfig {
  /** Milliseconds a player has to act on their turn before the server draws for them. */
  readonly turnMs: number;
  /** Milliseconds the Nullify window stays open after a play. */
  readonly reactionMs: number;
  /** Milliseconds a Trade target has to choose a card. */
  readonly tradeResponseMs: number;
  /** Milliseconds a shielded player has to place the Blast. */
  readonly blastPlacementMs: number;
}

/**
 * Every tunable rule of Blast Deck. A game stores the config it was created
 * with, so editing `DEFAULT_RULES` never affects games already in progress.
 */
export interface RuleConfig {
  readonly minPlayers: number;
  readonly maxPlayers: number;
  /** Cards dealt to each player, excluding the starting Shield. */
  readonly initialHandSize: number;
  /** Shields handed to each player at setup. */
  readonly initialShieldsPerPlayer: number;
  /** Total Shields in the game; the remainder after dealing goes into the deck. */
  readonly totalShields: number;
  /** Deck always contains at least this many spare Shields. */
  readonly minSpareShields: number;
  /** Blasts in the deck = playerCount - blastOffset (1 ⇒ exactly one survivor). */
  readonly blastOffset: number;
  /** How many cards Scout reveals. */
  readonly scoutDepth: number;
  /** Turns a Strike forces onto the next player. */
  readonly strikeTurns: number;
  /** Fixed deck counts for non-Blast, non-Shield, non-Creature kinds. */
  readonly deckCounts: Readonly<Record<FixedCountKind, number>>;
  /** Copies of each creature species in the deck. */
  readonly creaturesPerSpecies: number;
  readonly creatureSpecies: readonly CreatureSpecies[];
  /** `null` disables all timers (e.g. for tests or casual games). */
  readonly timers: TimerConfig | null;
}

export const DEFAULT_TIMERS: TimerConfig = {
  turnMs: 60_000,
  reactionMs: 5_000,
  tradeResponseMs: 20_000,
  blastPlacementMs: 20_000,
};

export const DEFAULT_RULES: RuleConfig = {
  minPlayers: 2,
  maxPlayers: 5,
  initialHandSize: 7,
  initialShieldsPerPlayer: 1,
  totalShields: 6,
  minSpareShields: 1,
  blastOffset: 1,
  scoutDepth: 3,
  strikeTurns: 2,
  deckCounts: {
    SKIP: 4,
    STRIKE: 4,
    REBOUND: 4,
    MIX: 4,
    SCOUT: 5,
    TRADE: 4,
    NULLIFY: 5,
  },
  creaturesPerSpecies: 4,
  creatureSpecies: ["EMBER_FOX", "STORM_OWL", "MUD_TOAD", "FROST_HARE", "THUNDER_YAK"],
  timers: DEFAULT_TIMERS,
};

/** Create a rule set by overriding parts of the defaults. */
export function createRules(overrides: Partial<RuleConfig> = {}): RuleConfig {
  return { ...DEFAULT_RULES, ...overrides };
}
