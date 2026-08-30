import { type Card } from "../types/card";
import { type CardCategory, getCardDefinition, getCreatureDefinition } from "./definitions";

/** Everything a UI needs to draw one card face. */
export interface CardFace {
  readonly title: string;
  readonly glyph: string;
  /** Rules text, or the creature's flavour line. */
  readonly text: string;
  readonly category: CardCategory;
}

/** Resolve the display metadata for a card instance (creatures use their species). */
export function cardFace(card: Card): CardFace {
  const definition = getCardDefinition(card.kind);
  if (card.kind === "CREATURE") {
    const creature = getCreatureDefinition(card.species);
    return {
      title: creature.name,
      glyph: creature.glyph,
      text: creature.flavour,
      category: definition.category,
    };
  }
  return {
    title: definition.name,
    glyph: definition.glyph,
    text: definition.text,
    category: definition.category,
  };
}

/** Short label for a list of cards, e.g. "Ember Fox + Ember Fox". */
export function describeCards(cards: readonly Card[]): string {
  return cards.map((card) => cardFace(card).title).join(" + ");
}
