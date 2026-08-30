import { describe, expect, it } from "vitest";
import { generateJoinCode, isValidJoinCode, JOIN_CODE_ALPHABET, normalizeJoinCode } from "./codes";
import { submittedActionSchema, toGameAction } from "./schemas";

describe("join codes", () => {
  it("generates valid, varied codes", () => {
    const codes = new Set(Array.from({ length: 200 }, generateJoinCode));
    expect(codes.size).toBeGreaterThan(190);
    for (const code of codes) expect(isValidJoinCode(code)).toBe(true);
  });

  it("excludes look-alike characters from the alphabet", () => {
    for (const ch of "0O1IL8") expect(JOIN_CODE_ALPHABET).not.toContain(ch);
  });

  it("normalises whitespace, dashes and case", () => {
    expect(normalizeJoinCode("  k7pq-2x ")).toBe("K7PQ2X");
    expect(normalizeJoinCode("k7p q2x")).toBe("K7PQ2X");
  });

  it("validates length and alphabet", () => {
    expect(isValidJoinCode("K7PQ2X")).toBe(true);
    expect(isValidJoinCode("K7PQ2")).toBe(false);
    expect(isValidJoinCode("K7PQ2XY")).toBe(false);
    expect(isValidJoinCode("K7PQ0X")).toBe(false);
    expect(isValidJoinCode("k7pq2x")).toBe(false);
  });
});

describe("submittedActionSchema", () => {
  const envelope = { actionId: "11111111-aaaa", playerId: "p1", expectedVersion: 3 };

  it("accepts every client action shape", () => {
    const ok = [
      { type: "START_GAME", ...envelope },
      { type: "DRAW_CARD", ...envelope },
      { type: "PLAY_CARD", ...envelope, cardId: "SKIP-1" },
      { type: "PLAY_CARD", ...envelope, cardId: "TRADE-1", targetPlayerId: "p2" },
      { type: "PLAY_PAIR", ...envelope, cardIds: ["A", "B"], targetPlayerId: "p2" },
      { type: "PLAY_NULLIFY", ...envelope, cardId: "NULLIFY-1" },
      { type: "PASS_REACTION", ...envelope },
      { type: "GIVE_CARD", ...envelope, cardId: "MIX-1" },
      { type: "PLACE_BLAST", ...envelope, position: 0 },
    ];
    for (const input of ok) expect(submittedActionSchema.safeParse(input).success).toBe(true);
  });

  it("rejects server-only and malformed actions", () => {
    const bad = [
      { type: "TIMEOUT", ...envelope, now: 1 },
      { type: "PLAY_CARD", ...envelope },
      { type: "PLAY_PAIR", ...envelope, cardIds: ["A"], targetPlayerId: "p2" },
      { type: "PLACE_BLAST", ...envelope, position: -1 },
      { type: "DRAW_CARD", ...envelope, expectedVersion: -1 },
      { type: "DRAW_CARD", ...envelope, actionId: "tiny" },
    ];
    for (const input of bad) expect(submittedActionSchema.safeParse(input).success).toBe(false);
  });

  it("splits the envelope into an engine action and a version", () => {
    const parsed = submittedActionSchema.parse({
      type: "PLAY_CARD",
      ...envelope,
      cardId: "SKIP-1",
    });
    expect(toGameAction(parsed)).toEqual({
      expectedVersion: 3,
      action: { type: "PLAY_CARD", actionId: envelope.actionId, playerId: "p1", cardId: "SKIP-1" },
    });
    const targeted = submittedActionSchema.parse({
      type: "PLAY_CARD",
      ...envelope,
      cardId: "TRADE-1",
      targetPlayerId: "p2",
    });
    expect(toGameAction(targeted).action).toMatchObject({ targetPlayerId: "p2" });
  });
});
