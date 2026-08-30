import { type RuleConfig } from "./config";

/** Card counts for one game, derived from the rules and the number of players. */
export interface DeckComposition {
  /** Blasts placed in the deck after dealing. */
  readonly blasts: number;
  /** Shields placed in the deck after each player received their starting Shields. */
  readonly spareShields: number;
  /** Shields dealt directly to hands (total, across all players). */
  readonly dealtShields: number;
  /** Non-Blast, non-Shield cards available for dealing and the deck. */
  readonly actionCards: number;
  readonly creatureCards: number;
  /** Total number of physical cards in the game (hands + deck). */
  readonly total: number;
}

export function blastCount(rules: RuleConfig, playerCount: number): number {
  return Math.max(0, playerCount - rules.blastOffset);
}

export function spareShieldCount(rules: RuleConfig, playerCount: number): number {
  const dealt = playerCount * rules.initialShieldsPerPlayer;
  return Math.max(rules.minSpareShields, rules.totalShields - dealt);
}

export function actionCardCount(rules: RuleConfig): number {
  return Object.values(rules.deckCounts).reduce((sum, n) => sum + n, 0);
}

export function creatureCardCount(rules: RuleConfig): number {
  return rules.creatureSpecies.length * rules.creaturesPerSpecies;
}

export function deckComposition(rules: RuleConfig, playerCount: number): DeckComposition {
  const blasts = blastCount(rules, playerCount);
  const spareShields = spareShieldCount(rules, playerCount);
  const dealtShields = playerCount * rules.initialShieldsPerPlayer;
  const actionCards = actionCardCount(rules);
  const creatureCards = creatureCardCount(rules);
  return {
    blasts,
    spareShields,
    dealtShields,
    actionCards,
    creatureCards,
    total: blasts + spareShields + dealtShields + actionCards + creatureCards,
  };
}

/**
 * Checks that a rule set can actually deal a game for `playerCount` players.
 * Returns a list of human-readable problems; empty means valid.
 */
export function validateRules(rules: RuleConfig, playerCount: number): string[] {
  const problems: string[] = [];

  if (rules.minPlayers < 2) problems.push("minPlayers must be at least 2");
  if (rules.maxPlayers < rules.minPlayers) problems.push("maxPlayers must be >= minPlayers");
  if (playerCount < rules.minPlayers || playerCount > rules.maxPlayers) {
    problems.push(`playerCount ${playerCount} outside ${rules.minPlayers}-${rules.maxPlayers}`);
  }
  if (rules.initialShieldsPerPlayer < 1) problems.push("each player needs at least 1 Shield");
  if (rules.scoutDepth < 1) problems.push("scoutDepth must be >= 1");
  if (rules.strikeTurns < 1) problems.push("strikeTurns must be >= 1");

  const dealable = actionCardCount(rules) + creatureCardCount(rules);
  const needed = playerCount * rules.initialHandSize;
  if (dealable < needed) {
    problems.push(`need ${needed} dealable cards for ${playerCount} players, have ${dealable}`);
  }

  if (blastCount(rules, playerCount) < 1) problems.push("deck must contain at least one Blast");

  return problems;
}
