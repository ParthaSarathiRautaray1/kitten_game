import { describe, expect, it } from "vitest";
import { createCreatureCard, createStandardCard } from "@/game/cards";
import { type GameEvent, type PlayerView } from "@/game/types";
import {
  describeEvent,
  handMode,
  headline,
  isCardSelectable,
  placeLabel,
  placementLabel,
  playerName,
  possessive,
  resolveSelection,
  rulesSections,
  standings,
  targetablePlayers,
  toggleSelection,
  waitingText,
} from "./board-model";

const skip = createStandardCard("SKIP", 1);
const trade = createStandardCard("TRADE", 1);
const shield = createStandardCard("SHIELD", 1);
const nullify = createStandardCard("NULLIFY", 1);
const fox1 = createCreatureCard("EMBER_FOX", 1);
const fox2 = createCreatureCard("EMBER_FOX", 2);
const owl = createCreatureCard("STORM_OWL", 1);
const hand = [skip, trade, shield, nullify, fox1, fox2, owl];

function view(overrides: Partial<PlayerView> = {}): PlayerView {
  return {
    gameId: "g",
    viewerId: "me",
    phase: "PLAYING",
    version: 3,
    players: [
      { id: "me", name: "Ada", seat: 0, status: "ALIVE", handSize: hand.length },
      { id: "bo", name: "Bo", seat: 1, status: "ALIVE", handSize: 4 },
      { id: "cy", name: "Cy", seat: 2, status: "ELIMINATED", handSize: 0 },
    ],
    hand,
    currentPlayerId: "me",
    turnDirection: 1,
    turnsRemaining: 1,
    deckSize: 12,
    discardTop: null,
    prompt: { kind: "YOUR_TURN", turnsRemaining: 1 },
    turnDeadlineAt: null,
    winnerId: null,
    recentEvents: [],
    ...overrides,
  };
}

describe("names", () => {
  it("calls the viewer You and everyone else by name", () => {
    const v = view();
    expect(playerName(v, "me")).toBe("You");
    expect(playerName(v, "bo")).toBe("Bo");
    expect(playerName(v, "nobody")).toBe("Someone");
    expect(possessive(v, "me")).toBe("Your");
    expect(possessive(v, "bo")).toBe("Bo’s");
  });

  it("only offers living opponents as targets", () => {
    expect(targetablePlayers(view()).map((p) => p.id)).toEqual(["bo"]);
  });
});

describe("hand modes", () => {
  it("maps each prompt to a hand mode", () => {
    expect(handMode({ kind: "YOUR_TURN", turnsRemaining: 1 })).toBe("PLAY");
    expect(handMode({ kind: "MAY_NULLIFY", deadlineAt: null })).toBe("NULLIFY");
    expect(handMode({ kind: "CHOOSE_CARD_TO_GIVE", toPlayerId: "bo", deadlineAt: null })).toBe(
      "GIVE",
    );
    expect(handMode({ kind: "PLACE_BLAST", deckSize: 3, deadlineAt: null })).toBe("LOCKED");
    expect(handMode({ kind: "NONE" })).toBe("LOCKED");
  });

  it("lets only legal cards be tapped in each mode", () => {
    expect(isCardSelectable(skip, "PLAY")).toBe(true);
    expect(isCardSelectable(fox1, "PLAY")).toBe(true);
    expect(isCardSelectable(shield, "PLAY")).toBe(false);
    expect(isCardSelectable(nullify, "PLAY")).toBe(false);
    expect(isCardSelectable(nullify, "NULLIFY")).toBe(true);
    expect(isCardSelectable(skip, "NULLIFY")).toBe(false);
    expect(isCardSelectable(shield, "GIVE")).toBe(true);
    expect(isCardSelectable(skip, "LOCKED")).toBe(false);
  });
});

describe("selection", () => {
  it("selects a single action card and reports whether it needs a target", () => {
    expect(resolveSelection(hand, [skip.id])).toEqual({
      kind: "CARD",
      card: skip,
      needsTarget: false,
    });
    expect(resolveSelection(hand, [trade.id])).toEqual({
      kind: "CARD",
      card: trade,
      needsTarget: true,
    });
  });

  it("builds a creature pair one tap at a time", () => {
    const one = toggleSelection(hand, [], fox1.id);
    expect(one).toEqual([fox1.id]);
    expect(resolveSelection(hand, one)).toEqual({
      kind: "CREATURE_ALONE",
      card: fox1,
      partners: [fox2],
    });

    const two = toggleSelection(hand, one, fox2.id);
    expect(two).toEqual([fox1.id, fox2.id]);
    expect(resolveSelection(hand, two)).toEqual({ kind: "PAIR", cards: [fox1, fox2] });
  });

  it("swaps species instead of mixing them, and replaces creatures with an action card", () => {
    expect(toggleSelection(hand, [fox1.id], owl.id)).toEqual([owl.id]);
    expect(toggleSelection(hand, [fox1.id, fox2.id], skip.id)).toEqual([skip.id]);
    expect(toggleSelection(hand, [skip.id], fox1.id)).toEqual([fox1.id]);
  });

  it("deselects on a second tap and ignores cards not in hand", () => {
    expect(toggleSelection(hand, [fox1.id, fox2.id], fox1.id)).toEqual([fox2.id]);
    expect(toggleSelection(hand, [skip.id], "GHOST-9")).toEqual([skip.id]);
    expect(resolveSelection(hand, ["GHOST-9"])).toEqual({ kind: "NONE" });
  });

  it("never reports a pair for two different species", () => {
    expect(resolveSelection(hand, [fox1.id, owl.id])).toEqual({ kind: "NONE" });
  });
});

describe("placement labels", () => {
  it("names the ends of the deck and counts from the top otherwise", () => {
    expect(placementLabel(0, 10)).toBe("Top of the deck");
    expect(placementLabel(10, 10)).toBe("Bottom of the deck");
    expect(placementLabel(1, 10)).toBe("1 card from the top");
    expect(placementLabel(4, 10)).toBe("4 cards from the top");
    expect(placementLabel(0, 0)).toBe("Top of the deck");
  });
});

describe("headline and waiting copy", () => {
  it("describes whose turn it is", () => {
    expect(headline(view())).toBe("Your turn");
    expect(headline(view({ currentPlayerId: "bo" }))).toBe("Bo’s turn");
    expect(headline(view({ phase: "FINISHED", winnerId: "bo" }))).toBe("Bo wins!");
    expect(headline(view({ phase: "FINISHED", winnerId: "me" }))).toBe("You win!");
  });

  it("explains what the viewer is waiting on", () => {
    expect(waitingText(view({ currentPlayerId: "bo", prompt: { kind: "NONE" } }))).toBe(
      "Waiting for Bo…",
    );
    expect(waitingText(view({ prompt: { kind: "NONE" } }))).toBe("Waiting for the other players…");
    const out = view({ viewerId: "cy", currentPlayerId: "bo", prompt: { kind: "NONE" } });
    expect(waitingText(out)).toBe("You’re out — watch how it ends.");
  });
});

describe("describeEvent", () => {
  const v = view();
  const cases: ReadonlyArray<readonly [GameEvent, string | null]> = [
    [{ type: "GAME_STARTED", firstPlayerId: "bo" }, "Bo goes first"],
    [{ type: "GAME_STARTED", firstPlayerId: "me" }, "You go first"],
    [{ type: "TURN_STARTED", playerId: "bo", turnsRemaining: 2 }, "Bo’s turn — 2 turns to take"],
    [{ type: "CARD_DRAWN", playerId: "me", card: skip }, "You drew Skip"],
    [{ type: "CARD_DRAWN", playerId: "bo", card: null }, "Bo drew a card"],
    [
      { type: "CARD_PLAYED", playerId: "bo", cards: [trade], targetPlayerId: "me" },
      "Bo played Trade on You",
    ],
    [
      { type: "CARD_PLAYED", playerId: "me", cards: [fox1, fox2], targetPlayerId: "bo" },
      "You played Ember Fox + Ember Fox on Bo",
    ],
    [{ type: "REACTION_OPENED", deadlineAt: null }, null],
    [{ type: "NULLIFY_PLAYED", playerId: "bo", nullifyCount: 1 }, "Bo played Nullify"],
    [
      { type: "NULLIFY_PLAYED", playerId: "me", nullifyCount: 2 },
      "You played Nullify — the play is back on",
    ],
    [{ type: "PLAY_CANCELLED", playerId: "bo", cards: [skip] }, "Bo’s Skip was cancelled"],
    [{ type: "PLAY_RESOLVED", playerId: "bo", cards: [skip] }, null],
    [{ type: "TURN_SKIPPED", playerId: "me" }, "You skip the draw"],
    [{ type: "STRIKE_LANDED", targetPlayerId: "bo", turnsOwed: 2 }, "Bo must take 2 turns"],
    [{ type: "DIRECTION_REVERSED", direction: -1 }, "Play now runs counter-clockwise"],
    [{ type: "DECK_SHUFFLED", playerId: "bo" }, "Bo shuffled the deck"],
    [
      { type: "CARDS_SCOUTED", playerId: "me", cards: [skip, owl] },
      "Top of the deck: Skip + Storm Owl",
    ],
    [{ type: "CARDS_SCOUTED", playerId: "bo", cards: [] }, "Bo peeked at the deck"],
    [{ type: "TRADE_REQUESTED", fromPlayerId: "bo", toPlayerId: "me" }, "Bo asked You for a card"],
    [
      {
        type: "CARD_TRANSFERRED",
        fromPlayerId: "me",
        toPlayerId: "bo",
        reason: "TRADE",
        card: skip,
      },
      "You gave Bo Skip",
    ],
    [
      {
        type: "CARD_TRANSFERRED",
        fromPlayerId: "bo",
        toPlayerId: "cy",
        reason: "PAIR_STEAL",
        card: null,
      },
      "Cy stole a card from Bo",
    ],
    [{ type: "BLAST_DRAWN", playerId: "bo" }, "Bo drew a Blast!"],
    [{ type: "SHIELD_USED", playerId: "bo", shieldCardId: shield.id }, "Bo used a Shield"],
    [
      { type: "BLAST_PLACED", playerId: "bo", position: null },
      "Bo slipped the Blast back into the deck",
    ],
    [{ type: "BLAST_PLACED", playerId: "me", position: 0 }, "You put the Blast top of the deck"],
    [{ type: "PLAYER_ELIMINATED", playerId: "bo" }, "Bo is out"],
    [{ type: "PLAYER_ELIMINATED", playerId: "me" }, "You are out"],
    [{ type: "TIMED_OUT", playerId: "bo", what: "TURN" }, "Bo ran out of time"],
    [{ type: "GAME_FINISHED", winnerId: "me" }, "You win!"],
    [{ type: "GAME_FINISHED", winnerId: "bo" }, "Bo wins!"],
  ];

  it.each(cases)("narrates %o", (event, expected) => {
    expect(describeEvent(event, v)).toBe(expected);
  });
});

describe("standings", () => {
  const finished = () =>
    view({ phase: "FINISHED", winnerId: "bo", prompt: { kind: "NONE" }, recentEvents: [] });

  it("puts the winner first, then the latest elimination", () => {
    const rows = standings(finished(), ["cy", "me"]);
    expect(rows.map((row) => [row.player.id, row.place, row.won])).toEqual([
      ["bo", 1, true],
      ["me", 2, false],
      ["cy", 3, false],
    ]);
  });

  it("falls back to status then seat when eliminations were not seen", () => {
    expect(standings(finished(), []).map((row) => row.player.id)).toEqual(["bo", "me", "cy"]);
  });

  it("ranks by elimination alone while nobody has won", () => {
    expect(standings(view(), ["cy"]).map((row) => row.player.id)).toEqual(["me", "bo", "cy"]);
  });

  it("labels placings with ordinals", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21].map(placeLabel)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
    ]);
  });
});

describe("card reference", () => {
  const sections = rulesSections();

  it("groups every card in the deck, hazard first", () => {
    expect(sections.map((section) => section.category)).toEqual([
      "HAZARD",
      "DEFENSE",
      "ACTION",
      "REACTION",
      "CREATURE",
    ]);
    expect(sections.flatMap((section) => section.entries)).toHaveLength(14);
  });

  it("uses the definitions as the source of truth", () => {
    const hazard = sections[0];
    expect(hazard?.entries.map((entry) => entry.title)).toEqual(["Blast"]);
    expect(hazard?.entries[0]?.card.kind).toBe("BLAST");
    expect(hazard?.note).toBeNull();
  });

  it("lists every creature under one shared pair rule", () => {
    const creatures = sections.at(-1);
    expect(creatures?.entries).toHaveLength(5);
    expect(creatures?.entries[0]?.title).toBe("Ember Fox");
    expect(creatures?.note).toContain("matching pair");
  });
});
