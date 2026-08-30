import { describe, expect, it } from "vitest";
import { createStandardCards, haveUniqueIds } from "../cards/factory";
import { countKind } from "../cards/predicates";
import { deckComposition } from "../rules/composition";
import { createRules, DEFAULT_RULES } from "../rules/config";
import { type Card } from "../types/card";
import { draw, insertAt, insertRandomly, isEmpty, isValidInsertPosition, peek } from "./deck";
import { createRng, createSeed } from "./rng";
import { createDealablePool, dealInitialSetup } from "./setup";
import { shuffle } from "./shuffle";

const cards = (n: number): Card[] => createStandardCards("SKIP", n);

describe("createRng", () => {
  it("is deterministic for the same seed", () => {
    const a = createRng("seed-1");
    const b = createRng("seed-1");
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it("differs across seeds", () => {
    const a = createRng("seed-1");
    const b = createRng("seed-2");
    expect(Array.from({ length: 5 }, () => a.next())).not.toEqual(
      Array.from({ length: 5 }, () => b.next()),
    );
  });

  it("produces floats in [0, 1) and ints in range", () => {
    const rng = createRng("range");
    for (let i = 0; i < 10_000; i++) {
      const f = rng.next();
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      const n = rng.int(7);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(7);
      expect(Number.isInteger(n)).toBe(true);
    }
  });

  it("covers every value of int(n) roughly uniformly", () => {
    const rng = createRng("uniform");
    const counts = new Array<number>(6).fill(0);
    for (let i = 0; i < 60_000; i++) counts[rng.int(6)]!++;
    for (const c of counts) expect(c).toBeGreaterThan(9_000);
  });

  it("rejects invalid bounds and empty picks", () => {
    const rng = createRng("x");
    expect(() => rng.int(0)).toThrow(RangeError);
    expect(() => rng.int(2.5)).toThrow(RangeError);
    expect(() => rng.pick([])).toThrow(RangeError);
    expect(rng.pick(["only"])).toBe("only");
  });
});

describe("createSeed", () => {
  it("produces 32 hex chars and does not repeat", () => {
    const seeds = new Set(Array.from({ length: 50 }, createSeed));
    expect(seeds.size).toBe(50);
    for (const s of seeds) expect(s).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe("shuffle", () => {
  it("is a permutation that does not mutate its input", () => {
    const input = cards(10);
    const copy = [...input];
    const out = shuffle(input, createRng("s"));
    expect(input).toEqual(copy);
    expect(out).toHaveLength(10);
    expect([...out].sort((a, b) => a.id.localeCompare(b.id))).toEqual(
      [...input].sort((a, b) => a.id.localeCompare(b.id)),
    );
  });

  it("is reproducible by seed and actually reorders", () => {
    const input = cards(20);
    const a = shuffle(input, createRng("same"));
    const b = shuffle(input, createRng("same"));
    expect(a).toEqual(b);
    expect(a.map((c) => c.id)).not.toEqual(input.map((c) => c.id));
  });

  it("handles empty and single-card inputs", () => {
    expect(shuffle([], createRng("e"))).toEqual([]);
    expect(shuffle(cards(1), createRng("e"))).toEqual(cards(1));
  });
});

describe("deck primitives", () => {
  const deck = cards(3); // SKIP-1 (top), SKIP-2, SKIP-3

  it("draws from the top without mutating", () => {
    const { card, deck: rest } = draw(deck);
    expect(card.id).toBe("SKIP-1");
    expect(rest.map((c) => c.id)).toEqual(["SKIP-2", "SKIP-3"]);
    expect(deck).toHaveLength(3);
  });

  it("refuses to draw from an empty deck", () => {
    expect(isEmpty([])).toBe(true);
    expect(() => draw([])).toThrow(RangeError);
  });

  it("peeks without removing and clamps to deck size", () => {
    expect(peek(deck, 2).map((c) => c.id)).toEqual(["SKIP-1", "SKIP-2"]);
    expect(peek(deck, 10)).toHaveLength(3);
    expect(peek(deck, 0)).toEqual([]);
    expect(() => peek(deck, -1)).toThrow(RangeError);
    expect(deck).toHaveLength(3);
  });

  it("inserts at top, middle and bottom", () => {
    const blast: Card = { id: "BLAST-1", kind: "BLAST" };
    expect(insertAt(deck, blast, 0).map((c) => c.id)[0]).toBe("BLAST-1");
    expect(insertAt(deck, blast, 3).map((c) => c.id)[3]).toBe("BLAST-1");
    expect(insertAt(deck, blast, 1).map((c) => c.id)).toEqual([
      "SKIP-1",
      "BLAST-1",
      "SKIP-2",
      "SKIP-3",
    ]);
    expect(deck).toHaveLength(3);
  });

  it("validates insert positions", () => {
    expect(isValidInsertPosition(deck, 0)).toBe(true);
    expect(isValidInsertPosition(deck, 3)).toBe(true);
    expect(isValidInsertPosition(deck, 4)).toBe(false);
    expect(isValidInsertPosition(deck, -1)).toBe(false);
    expect(isValidInsertPosition(deck, 1.5)).toBe(false);
    expect(() => insertAt(deck, cards(1)[0]!, 4)).toThrow(RangeError);
  });

  it("random insertion keeps every card and can reach both ends", () => {
    const blast: Card = { id: "BLAST-1", kind: "BLAST" };
    const positions = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const out = insertRandomly(deck, blast, createRng(`r${i}`));
      expect(out).toHaveLength(4);
      positions.add(out.findIndex((c) => c.id === "BLAST-1"));
    }
    expect(positions).toEqual(new Set([0, 1, 2, 3]));
  });
});

describe("dealInitialSetup", () => {
  const PLAYER_COUNTS = [2, 3, 4, 5] as const;

  it.each(PLAYER_COUNTS)("deals a legal opening for %i players", (n) => {
    const { hands, deck } = dealInitialSetup(DEFAULT_RULES, n, createRng("deal"));
    const composition = deckComposition(DEFAULT_RULES, n);
    const all = [...hands.flat(), ...deck];

    expect(hands).toHaveLength(n);
    for (const hand of hands) {
      expect(hand).toHaveLength(DEFAULT_RULES.initialHandSize + 1);
      expect(countKind(hand, "SHIELD")).toBe(1);
      expect(countKind(hand, "BLAST")).toBe(0);
    }
    expect(countKind(deck, "BLAST")).toBe(n - 1);
    expect(countKind(deck, "SHIELD")).toBe(composition.spareShields);
    expect(all).toHaveLength(composition.total);
    expect(haveUniqueIds(all)).toBe(true);
  });

  it("is reproducible from the seed", () => {
    const a = dealInitialSetup(DEFAULT_RULES, 4, createRng("replay"));
    const b = dealInitialSetup(DEFAULT_RULES, 4, createRng("replay"));
    expect(a).toEqual(b);
    const c = dealInitialSetup(DEFAULT_RULES, 4, createRng("other"));
    expect(c.deck.map((x) => x.id)).not.toEqual(a.deck.map((x) => x.id));
  });

  it("shuffles the deck so Blasts are not clustered at the bottom", () => {
    const { deck } = dealInitialSetup(DEFAULT_RULES, 5, createRng("spread"));
    const blastIndices = deck.flatMap((c, i) => (c.kind === "BLAST" ? [i] : []));
    expect(blastIndices).toHaveLength(4);
    expect(Math.min(...blastIndices)).toBeLessThan(deck.length - 4);
  });

  it("includes the whole dealable pool exactly once", () => {
    const pool = createDealablePool(DEFAULT_RULES);
    const { hands, deck } = dealInitialSetup(DEFAULT_RULES, 3, createRng("pool"));
    const dealt = [...hands.flat(), ...deck].filter(
      (c) => c.kind !== "BLAST" && c.kind !== "SHIELD",
    );
    expect(dealt.map((c) => c.id).sort()).toEqual(pool.map((c) => c.id).sort());
  });

  it("respects custom rules", () => {
    const rules = createRules({ initialHandSize: 3, initialShieldsPerPlayer: 2, totalShields: 8 });
    const { hands, deck } = dealInitialSetup(rules, 2, createRng("custom"));
    for (const hand of hands) {
      expect(hand).toHaveLength(5);
      expect(countKind(hand, "SHIELD")).toBe(2);
    }
    expect(countKind(deck, "SHIELD")).toBe(4);
  });

  it("rejects impossible configurations", () => {
    expect(() => dealInitialSetup(DEFAULT_RULES, 1, createRng("x"))).toThrow(/outside/);
    expect(() => dealInitialSetup(DEFAULT_RULES, 6, createRng("x"))).toThrow(/outside/);
    expect(() => dealInitialSetup(createRules({ initialHandSize: 99 }), 2, createRng("x"))).toThrow(
      /dealable/,
    );
  });
});
