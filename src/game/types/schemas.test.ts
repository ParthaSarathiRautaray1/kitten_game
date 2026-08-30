import { describe, expect, it } from "vitest";
import { DEFAULT_RULES } from "../rules/config";
import { type GameState } from "./state";
import { gameStateSchema, parseGameState, parseRuleConfig } from "./schemas";

const sampleState: GameState = {
  id: "game_1",
  phase: "PLAYING",
  rules: DEFAULT_RULES,
  version: 3,
  players: [
    {
      id: "p1",
      name: "Ada",
      seat: 0,
      status: "ALIVE",
      hand: [
        { id: "SHIELD-1", kind: "SHIELD" },
        { id: "CREATURE-EMBER_FOX-1", kind: "CREATURE", species: "EMBER_FOX" },
      ],
    },
    { id: "p2", name: "Bo", seat: 1, status: "ELIMINATED", hand: [] },
  ],
  currentPlayerId: "p1",
  turnDirection: -1,
  turnsRemaining: 2,
  deck: [{ id: "BLAST-1", kind: "BLAST" }],
  discard: [{ id: "SKIP-1", kind: "SKIP" }],
  pending: {
    kind: "REACTION",
    play: { playerId: "p1", cardIds: ["SKIP-1"], targetPlayerId: null },
    nullifyCount: 1,
    passedBy: ["p2"],
    deadlineAt: 1_700_000_000_000,
  },
  turnDeadlineAt: null,
  winnerId: null,
};

describe("gameStateSchema", () => {
  it("round-trips a full state through JSON", () => {
    const parsed = parseGameState(JSON.parse(JSON.stringify(sampleState)));
    expect(parsed).toEqual(sampleState);
  });

  it("accepts every pending variant and null", () => {
    const variants: GameState["pending"][] = [
      null,
      { kind: "TRADE_RESPONSE", fromPlayerId: "p1", toPlayerId: "p2", deadlineAt: null },
      { kind: "BLAST_PLACEMENT", playerId: "p1", blastCardId: "BLAST-1", deadlineAt: 5 },
    ];
    for (const pending of variants) {
      expect(gameStateSchema.safeParse({ ...sampleState, pending }).success).toBe(true);
    }
  });

  it("rejects an unknown card kind", () => {
    const bad = { ...sampleState, deck: [{ id: "X-1", kind: "LASER" }] };
    expect(gameStateSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects a creature without a species", () => {
    const bad = { ...sampleState, deck: [{ id: "C-1", kind: "CREATURE" }] };
    expect(gameStateSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects an invalid turn direction", () => {
    expect(gameStateSchema.safeParse({ ...sampleState, turnDirection: 0 }).success).toBe(false);
  });

  it("rejects a negative version", () => {
    expect(gameStateSchema.safeParse({ ...sampleState, version: -1 }).success).toBe(false);
  });

  it("throws a ZodError on garbage input", () => {
    expect(() => parseGameState({ hello: "world" })).toThrow();
  });
});

describe("ruleConfigSchema", () => {
  it("accepts the default rules", () => {
    expect(parseRuleConfig(DEFAULT_RULES)).toEqual(DEFAULT_RULES);
  });

  it("accepts rules with timers disabled", () => {
    expect(parseRuleConfig({ ...DEFAULT_RULES, timers: null }).timers).toBeNull();
  });

  it("rejects a missing deck count", () => {
    const deckCounts = Object.fromEntries(
      Object.entries(DEFAULT_RULES.deckCounts).filter(([kind]) => kind !== "SKIP"),
    );
    expect(() => parseRuleConfig({ ...DEFAULT_RULES, deckCounts })).toThrow();
  });
});
