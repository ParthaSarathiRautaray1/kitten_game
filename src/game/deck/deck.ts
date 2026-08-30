import { type Card } from "../types/card";
import { type Rng } from "./rng";

/**
 * Immutable deck primitives. A deck is a readonly array; index 0 is the top.
 * Every function returns new arrays and never mutates its input.
 */

export interface DrawResult {
  readonly card: Card;
  readonly deck: readonly Card[];
}

/** Take the top card. Throws on an empty deck — callers must check `isEmpty`. */
export function draw(deck: readonly Card[]): DrawResult {
  const card = deck[0];
  if (!card) throw new RangeError("Cannot draw from an empty deck");
  return { card, deck: deck.slice(1) };
}

export function isEmpty(deck: readonly Card[]): boolean {
  return deck.length === 0;
}

/** Look at up to `count` cards from the top without removing them. */
export function peek(deck: readonly Card[], count: number): readonly Card[] {
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError(`peek() count must be a non-negative integer, got ${count}`);
  }
  return deck.slice(0, count);
}

/**
 * Insert a card at `position`: 0 = top, `deck.length` = bottom.
 * Throws for positions outside that range.
 */
export function insertAt(deck: readonly Card[], card: Card, position: number): Card[] {
  if (!isValidInsertPosition(deck, position)) {
    throw new RangeError(`Insert position ${position} is outside 0..${deck.length}`);
  }
  return [...deck.slice(0, position), card, ...deck.slice(position)];
}

export function isValidInsertPosition(deck: readonly Card[], position: number): boolean {
  return Number.isInteger(position) && position >= 0 && position <= deck.length;
}

/** A uniformly random valid insert position (used when a placement times out). */
export function randomInsertPosition(deck: readonly Card[], rng: Rng): number {
  return rng.int(deck.length + 1);
}

/** Insert a card somewhere random. */
export function insertRandomly(deck: readonly Card[], card: Card, rng: Rng): Card[] {
  return insertAt(deck, card, randomInsertPosition(deck, rng));
}
