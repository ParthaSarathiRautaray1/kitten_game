import { describe, expect, it } from "vitest";
import {
  actionCardCount,
  blastCount,
  creatureCardCount,
  deckComposition,
  spareShieldCount,
  validateRules,
} from "./composition";
import { createRules, DEFAULT_RULES } from "./config";

const PLAYER_COUNTS = [2, 3, 4, 5] as const;

describe("DEFAULT_RULES", () => {
  it.each(PLAYER_COUNTS)("is valid for %i players", (n) => {
    expect(validateRules(DEFAULT_RULES, n)).toEqual([]);
  });

  it.each(PLAYER_COUNTS)("deals exactly one fewer Blast than players (%i)", (n) => {
    expect(blastCount(DEFAULT_RULES, n)).toBe(n - 1);
  });

  it.each(PLAYER_COUNTS)("always leaves at least one spare Shield in the deck (%i)", (n) => {
    expect(spareShieldCount(DEFAULT_RULES, n)).toBeGreaterThanOrEqual(1);
  });

  it("puts the remaining Shields into the deck", () => {
    expect(spareShieldCount(DEFAULT_RULES, 2)).toBe(4);
    expect(spareShieldCount(DEFAULT_RULES, 5)).toBe(1);
  });

  it("has enough dealable cards for a full table", () => {
    const dealable = actionCardCount(DEFAULT_RULES) + creatureCardCount(DEFAULT_RULES);
    expect(dealable).toBeGreaterThanOrEqual(
      DEFAULT_RULES.maxPlayers * DEFAULT_RULES.initialHandSize,
    );
  });

  it("sums the composition correctly", () => {
    expect(deckComposition(DEFAULT_RULES, 4)).toEqual({
      blasts: 3,
      spareShields: 2,
      dealtShields: 4,
      actionCards: 30,
      creatureCards: 20,
      total: 59,
    });
  });
});

describe("validateRules", () => {
  it("rejects player counts outside the allowed range", () => {
    expect(validateRules(DEFAULT_RULES, 1)).toContainEqual(expect.stringContaining("outside"));
    expect(validateRules(DEFAULT_RULES, 6)).toContainEqual(expect.stringContaining("outside"));
  });

  it("rejects rules that cannot deal enough cards", () => {
    const tiny = createRules({ initialHandSize: 50 });
    expect(validateRules(tiny, 2)).toContainEqual(expect.stringContaining("dealable"));
  });

  it("rejects rules without a Blast", () => {
    const safe = createRules({ blastOffset: 5 });
    expect(validateRules(safe, 2)).toContainEqual(expect.stringContaining("Blast"));
  });

  it("rejects rules where players start without a Shield", () => {
    const cruel = createRules({ initialShieldsPerPlayer: 0 });
    expect(validateRules(cruel, 2)).toContainEqual(expect.stringContaining("Shield"));
  });
});

describe("createRules", () => {
  it("overrides only the given fields", () => {
    const rules = createRules({ timers: null, scoutDepth: 5 });
    expect(rules.timers).toBeNull();
    expect(rules.scoutDepth).toBe(5);
    expect(rules.initialHandSize).toBe(DEFAULT_RULES.initialHandSize);
  });

  it("does not mutate the defaults", () => {
    createRules({ initialHandSize: 1 });
    expect(DEFAULT_RULES.initialHandSize).toBe(7);
  });
});
