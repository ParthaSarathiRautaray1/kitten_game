import { describe, expect, it } from "vitest";
import { createStandardCard } from "@/game/cards";
import { type GameEvent, type PlayerView } from "@/game/types";
import { EMPTY_LOG, MAX_ENTRIES, type LogState, reduceLog } from "./log-model";

const skip = createStandardCard("SKIP", 1);
const scouted = [createStandardCard("SHIELD", 1), createStandardCard("MIX", 1)];

function view(version: number, recentEvents: readonly GameEvent[]): PlayerView {
  return {
    gameId: "g",
    viewerId: "me",
    phase: "PLAYING",
    version,
    players: [
      { id: "me", name: "Ada", seat: 0, status: "ALIVE", handSize: 3 },
      { id: "bo", name: "Bo", seat: 1, status: "ALIVE", handSize: 4 },
      { id: "cy", name: "Cy", seat: 2, status: "ALIVE", handSize: 2 },
    ],
    hand: [skip],
    currentPlayerId: "me",
    turnDirection: 1,
    turnsRemaining: 1,
    deckSize: 10,
    discardTop: null,
    prompt: { kind: "NONE" },
    turnDeadlineAt: null,
    winnerId: null,
    recentEvents,
  };
}

/** Fold a sequence of versions, one event list each. */
function fold(batches: readonly (readonly GameEvent[])[]): LogState {
  return batches.reduce<LogState>(
    (state, events, index) => reduceLog(state, view(index + 1, events)),
    EMPTY_LOG,
  );
}

describe("reduceLog", () => {
  it("accumulates narrated events across versions and skips silent ones", () => {
    const log = fold([
      [{ type: "GAME_STARTED", firstPlayerId: "me" }],
      [
        { type: "REACTION_OPENED", deadlineAt: null },
        { type: "CARD_DRAWN", playerId: "bo", card: null },
      ],
    ]);
    expect(log.entries.map((entry) => entry.text)).toEqual(["You go first", "Bo drew a card"]);
    expect(log.version).toBe(2);
  });

  it("caps the log at MAX_ENTRIES, keeping the newest", () => {
    const batches = Array.from({ length: MAX_ENTRIES + 5 }, (): readonly GameEvent[] => [
      { type: "DECK_SHUFFLED", playerId: "bo" },
    ]);
    const log = fold(batches);
    expect(log.entries).toHaveLength(MAX_ENTRIES);
    expect(log.entries.at(-1)?.id).toBe(`${MAX_ENTRIES + 5}-0`);
  });

  it("keeps a Scout peek until the top of the deck can have changed", () => {
    const peeked = fold([[{ type: "CARDS_SCOUTED", playerId: "me", cards: scouted }]]);
    expect(peeked.scoutedTop).toEqual(scouted);

    const stale = reduceLog(peeked, view(2, [{ type: "CARD_DRAWN", playerId: "bo", card: null }]));
    expect(stale.scoutedTop).toBeNull();
  });

  it("ignores another player's redacted Scout", () => {
    const log = fold([[{ type: "CARDS_SCOUTED", playerId: "bo", cards: [] }]]);
    expect(log.scoutedTop).toBeNull();
  });

  it("remembers the play under reaction and forgets it once it settles", () => {
    const played = fold([
      [{ type: "CARD_PLAYED", playerId: "bo", cards: [skip], targetPlayerId: null }],
    ]);
    expect(played.lastPlay).toBe("Bo played Skip");

    const settled = reduceLog(
      played,
      view(2, [{ type: "PLAY_RESOLVED", playerId: "bo", cards: [skip] }]),
    );
    expect(settled.lastPlay).toBeNull();
  });

  it("records eliminations in order, without duplicates", () => {
    const log = fold([
      [{ type: "PLAYER_ELIMINATED", playerId: "cy" }],
      [{ type: "PLAYER_ELIMINATED", playerId: "cy" }],
      [{ type: "PLAYER_ELIMINATED", playerId: "bo" }],
    ]);
    expect(log.eliminationOrder).toEqual(["cy", "bo"]);
  });
});
