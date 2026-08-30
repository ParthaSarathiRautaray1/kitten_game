import { describe, expect, it } from "vitest";
import { createStandardCard } from "@/game/cards";
import { type PlayerStatus, type PlayerView, type ViewerPrompt } from "@/game/types";
import { announcement, boardLocked, connectionNotice } from "./presence";

const skip = createStandardCard("SKIP", 1);

function view(
  overrides: Partial<PlayerView> = {},
  viewerStatus: PlayerStatus = "ALIVE",
): PlayerView {
  return {
    gameId: "g",
    viewerId: "me",
    phase: "PLAYING",
    version: 4,
    players: [
      { id: "me", name: "Ada", seat: 0, status: viewerStatus, handSize: 1 },
      { id: "bo", name: "Bo", seat: 1, status: "ALIVE", handSize: 3 },
    ],
    hand: [skip],
    currentPlayerId: "me",
    turnDirection: 1,
    turnsRemaining: 1,
    deckSize: 8,
    discardTop: null,
    prompt: { kind: "YOUR_TURN", turnsRemaining: 1 },
    turnDeadlineAt: null,
    winnerId: null,
    recentEvents: [],
    ...overrides,
  };
}

describe("connectionNotice", () => {
  it("warns only once the stream has actually dropped", () => {
    expect(connectionNotice("connecting")).toBeNull();
    expect(connectionNotice("live")).toBeNull();
    expect(connectionNotice("reconnecting")).toEqual({
      tone: "WARN",
      text: "Connection lost. Reconnecting to the table…",
    });
  });
});

describe("boardLocked", () => {
  it("accepts input only on a live stream, in a running game, while alive", () => {
    expect(boardLocked("live", view())).toBe(false);
    expect(boardLocked("connecting", view())).toBe(false);
  });

  it("locks while reconnecting, once finished, and for eliminated players", () => {
    expect(boardLocked("reconnecting", view())).toBe(true);
    expect(boardLocked("live", view({ phase: "FINISHED", winnerId: "bo" }))).toBe(true);
    expect(boardLocked("live", view({}, "ELIMINATED"))).toBe(true);
  });
});

describe("announcement", () => {
  const latest = { id: "4-0", text: "Bo played Skip" };

  it("reads the newest event, then what the board is waiting on", () => {
    expect(announcement(view(), latest)).toBe("Bo played Skip. Your turn.");
  });

  it("keeps the event's own punctuation", () => {
    expect(
      announcement(view({ prompt: { kind: "NONE" } }), { id: "4-0", text: "Bo drew a Blast!" }),
    ).toBe("Bo drew a Blast!");
  });

  it("does not say the same thing twice", () => {
    expect(announcement(view(), { id: "4-0", text: "Your turn" })).toBe("Your turn.");
  });

  it("says nothing when nothing has happened and nothing is asked", () => {
    expect(announcement(view({ prompt: { kind: "NONE" } }), null)).toBe("");
  });

  const prompts: readonly [ViewerPrompt, string][] = [
    [{ kind: "MAY_NULLIFY", deadlineAt: null }, "You may play Nullify."],
    [
      { kind: "CHOOSE_CARD_TO_GIVE", toPlayerId: "bo", deadlineAt: null },
      "Choose a card to give Bo.",
    ],
    [{ kind: "PLACE_BLAST", deckSize: 8, deadlineAt: null }, "Put the Blast back into the deck."],
  ];

  it.each(prompts)("speaks the %o prompt", (prompt, expected) => {
    expect(announcement(view({ prompt }), null)).toBe(expected);
  });

  it("announces the result once the game is over", () => {
    expect(
      announcement(view({ phase: "FINISHED", winnerId: "me", prompt: { kind: "NONE" } }), null),
    ).toBe("You win!");
  });
});
