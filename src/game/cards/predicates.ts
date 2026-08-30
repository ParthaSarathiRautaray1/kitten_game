import { type Card, type CardId, type CardKind, type CreatureCard } from "../types/card";
import { CARD_DEFINITIONS } from "./definitions";

export function isKind<K extends CardKind>(
  card: Card,
  kind: K,
): card is Extract<Card, { kind: K }> {
  return card.kind === kind;
}

export function isCreature(card: Card): card is CreatureCard {
  return card.kind === "CREATURE";
}

export function isBlast(card: Card): boolean {
  return card.kind === "BLAST";
}

export function isShield(card: Card): boolean {
  return card.kind === "SHIELD";
}

export function isNullify(card: Card): boolean {
  return card.kind === "NULLIFY";
}

/** Can this card be played on its own from hand during the action phase? */
export function isPlayableAlone(card: Card): boolean {
  return CARD_DEFINITIONS[card.kind].playable;
}

export function endsTurn(card: Card): boolean {
  return CARD_DEFINITIONS[card.kind].endsTurn;
}

export function requiresTarget(card: Card): boolean {
  return CARD_DEFINITIONS[card.kind].requiresTarget;
}

export function isNullifiable(card: Card): boolean {
  return CARD_DEFINITIONS[card.kind].nullifiable;
}

/** Two distinct creature cards of the same species. */
export function isMatchingPair(a: Card, b: Card): boolean {
  return a.id !== b.id && isCreature(a) && isCreature(b) && a.species === b.species;
}

export function findCard(hand: readonly Card[], id: CardId): Card | undefined {
  return hand.find((card) => card.id === id);
}

export function hasCard(hand: readonly Card[], id: CardId): boolean {
  return hand.some((card) => card.id === id);
}

export function findCardOfKind(hand: readonly Card[], kind: CardKind): Card | undefined {
  return hand.find((card) => card.kind === kind);
}

export function countKind(cards: readonly Card[], kind: CardKind): number {
  return cards.reduce((n, card) => (card.kind === kind ? n + 1 : n), 0);
}

/**
 * Returns a new hand without the given ids. Throws if any id is missing, so
 * callers never silently "remove" a card the player did not have.
 */
export function removeCards(hand: readonly Card[], ids: readonly CardId[]): Card[] {
  const remaining = [...hand];
  for (const id of ids) {
    const index = remaining.findIndex((card) => card.id === id);
    if (index === -1) throw new Error(`Card ${id} is not in hand`);
    remaining.splice(index, 1);
  }
  return remaining;
}
