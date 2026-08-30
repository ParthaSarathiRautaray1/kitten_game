import { describe, expect, it } from "vitest";
import { CARD_KINDS, CREATURE_SPECIES, type Card } from "../types/card";
import { cardSchema } from "../types/schemas";
import {
  CARD_DEFINITIONS,
  CREATURE_DEFINITIONS,
  listCardDefinitions,
  listCreatureDefinitions,
} from "./definitions";
import {
  createCreatureCard,
  createCreatureCards,
  createStandardCard,
  createStandardCards,
  haveUniqueIds,
  parseCardId,
} from "./factory";
import {
  countKind,
  endsTurn,
  findCard,
  hasCard,
  isMatchingPair,
  isNullifiable,
  isPlayableAlone,
  removeCards,
  requiresTarget,
} from "./predicates";

describe("definitions", () => {
  it("covers every card kind exactly once, in canonical order", () => {
    expect(listCardDefinitions().map((d) => d.kind)).toEqual([...CARD_KINDS]);
    for (const kind of CARD_KINDS) expect(CARD_DEFINITIONS[kind].kind).toBe(kind);
  });

  it("covers every creature species", () => {
    expect(listCreatureDefinitions().map((d) => d.species)).toEqual([...CREATURE_SPECIES]);
    for (const species of CREATURE_SPECIES) {
      expect(CREATURE_DEFINITIONS[species].name.length).toBeGreaterThan(0);
    }
  });

  it("has unique, non-empty names and text", () => {
    const names = listCardDefinitions().map((d) => d.name);
    expect(new Set(names).size).toBe(names.length);
    for (const d of listCardDefinitions()) expect(d.text.length).toBeGreaterThan(10);
  });

  it("encodes the rulebook behaviour flags", () => {
    const flags = (kind: Card["kind"]) => {
      const d = CARD_DEFINITIONS[kind];
      return [d.playable, d.endsTurn, d.requiresTarget, d.reaction, d.nullifiable];
    };
    expect(flags("BLAST")).toEqual([false, false, false, false, false]);
    expect(flags("SHIELD")).toEqual([false, false, false, false, false]);
    expect(flags("SKIP")).toEqual([true, true, false, false, true]);
    expect(flags("STRIKE")).toEqual([true, true, false, false, true]);
    expect(flags("REBOUND")).toEqual([true, true, false, false, true]);
    expect(flags("MIX")).toEqual([true, false, false, false, true]);
    expect(flags("SCOUT")).toEqual([true, false, false, false, true]);
    expect(flags("TRADE")).toEqual([true, false, true, false, true]);
    expect(flags("NULLIFY")).toEqual([false, false, false, true, true]);
    expect(flags("CREATURE")).toEqual([false, false, true, false, true]);
  });

  it("only turn-ending cards end the turn", () => {
    const ending = listCardDefinitions()
      .filter((d) => d.endsTurn)
      .map((d) => d.kind);
    expect(ending).toEqual(["SKIP", "STRIKE", "REBOUND"]);
  });
});

describe("factory", () => {
  it("creates standard cards with readable ids", () => {
    expect(createStandardCard("SKIP", 3)).toEqual({ id: "SKIP-3", kind: "SKIP" });
  });

  it("creates creature cards with species in the id", () => {
    expect(createCreatureCard("STORM_OWL", 2)).toEqual({
      id: "CREATURE-STORM_OWL-2",
      kind: "CREATURE",
      species: "STORM_OWL",
    });
  });

  it("rejects non-positive or fractional indices", () => {
    expect(() => createStandardCard("SKIP", 0)).toThrow(RangeError);
    expect(() => createCreatureCard("MUD_TOAD", 1.5)).toThrow(RangeError);
  });

  it("creates runs of unique cards", () => {
    const skips = createStandardCards("SKIP", 4);
    expect(skips.map((c) => c.id)).toEqual(["SKIP-1", "SKIP-2", "SKIP-3", "SKIP-4"]);

    const creatures = createCreatureCards(4);
    expect(creatures).toHaveLength(20);
    expect(haveUniqueIds(creatures)).toBe(true);
    expect(countKind(creatures, "CREATURE")).toBe(20);
  });

  it("creates creatures only for the requested species", () => {
    const cards = createCreatureCards(2, ["EMBER_FOX"]);
    expect(cards.map((c) => c.id)).toEqual(["CREATURE-EMBER_FOX-1", "CREATURE-EMBER_FOX-2"]);
  });

  it("produces cards that satisfy the Zod card schema", () => {
    for (const card of [...createStandardCards("TRADE", 2), ...createCreatureCards(1)]) {
      expect(cardSchema.safeParse(card).success).toBe(true);
    }
  });

  it("detects duplicate ids", () => {
    const a = createStandardCard("MIX", 1);
    expect(haveUniqueIds([a, a])).toBe(false);
  });

  it("parses ids back into their parts and rejects garbage", () => {
    expect(parseCardId("SKIP-7")).toEqual({ kind: "SKIP", index: 7 });
    expect(parseCardId("CREATURE-FROST_HARE-2")).toEqual({
      kind: "CREATURE",
      species: "FROST_HARE",
      index: 2,
    });
    expect(parseCardId("CREATURE-DRAGON-1")).toBeNull();
    expect(parseCardId("LASER-1")).toBeNull();
    expect(parseCardId("SKIP-0")).toBeNull();
    expect(parseCardId("nonsense")).toBeNull();
    expect(parseCardId("CREATURE-1")).toBeNull();
  });
});

describe("predicates", () => {
  const fox1 = createCreatureCard("EMBER_FOX", 1);
  const fox2 = createCreatureCard("EMBER_FOX", 2);
  const owl = createCreatureCard("STORM_OWL", 1);
  const skip = createStandardCard("SKIP", 1);
  const trade = createStandardCard("TRADE", 1);
  const hand: Card[] = [fox1, fox2, owl, skip, trade];

  it("identifies matching creature pairs", () => {
    expect(isMatchingPair(fox1, fox2)).toBe(true);
    expect(isMatchingPair(fox1, owl)).toBe(false);
    expect(isMatchingPair(fox1, fox1)).toBe(false);
    expect(isMatchingPair(skip, skip)).toBe(false);
  });

  it("reads behaviour from the definitions", () => {
    expect(isPlayableAlone(skip)).toBe(true);
    expect(isPlayableAlone(fox1)).toBe(false);
    expect(endsTurn(skip)).toBe(true);
    expect(endsTurn(trade)).toBe(false);
    expect(requiresTarget(trade)).toBe(true);
    expect(isNullifiable(createStandardCard("SHIELD", 1))).toBe(false);
  });

  it("finds cards in a hand", () => {
    expect(findCard(hand, "SKIP-1")).toBe(skip);
    expect(findCard(hand, "SKIP-2")).toBeUndefined();
    expect(hasCard(hand, "CREATURE-STORM_OWL-1")).toBe(true);
  });

  it("removes cards immutably and refuses missing ids", () => {
    const rest = removeCards(hand, ["SKIP-1", "CREATURE-EMBER_FOX-2"]);
    expect(rest.map((c) => c.id)).toEqual([
      "CREATURE-EMBER_FOX-1",
      "CREATURE-STORM_OWL-1",
      "TRADE-1",
    ]);
    expect(hand).toHaveLength(5);
    expect(() => removeCards(hand, ["SKIP-1", "SKIP-1"])).toThrow(/not in hand/);
  });
});
