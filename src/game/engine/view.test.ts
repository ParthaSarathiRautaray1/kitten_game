import { describe, expect, it } from "vitest";
import { createCreatureCard, createStandardCard } from "../cards/factory";
import { createRng } from "../deck/rng";
import { createRules } from "../rules/config";
import { type GameEvent, type GameState, type Player } from "../types";
import { apply } from "./apply";
import { addPlayer, createGame, removePlayer } from "./lobby";
import { promptFor, redactEvent, toPlayerView } from "./view";

const rules = createRules({ timers: null });
const skip = createStandardCard("SKIP", 1);
const owl = createCreatureCard("STORM_OWL", 1);
const fox = createCreatureCard("EMBER_FOX", 1);

function state(overrides: Partial<GameState> = {}): GameState {
  const players: Player[] = [
    { id: "p1", name: "Ada", seat: 0, status: "ALIVE", hand: [skip, owl] },
    { id: "p2", name: "Bo", seat: 1, status: "ALIVE", hand: [fox] },
    { id: "p3", name: "Cy", seat: 2, status: "ELIMINATED", hand: [] },
  ];
  return {
    id: "game",
    phase: "PLAYING",
    rules,
    version: 4,
    players,
    currentPlayerId: "p1",
    turnDirection: 1,
    turnsRemaining: 2,
    deck: [createStandardCard("BLAST", 1), createStandardCard("MIX", 1)],
    discard: [createStandardCard("SCOUT", 1), createStandardCard("TRADE", 1)],
    pending: null,
    turnDeadlineAt: null,
    winnerId: null,
    ...overrides,
  };
}

describe("toPlayerView", () => {
  it("shows the viewer their own hand and only hand sizes for others", () => {
    const view = toPlayerView(state(), "p1");
    expect(view.hand).toEqual([skip, owl]);
    expect(view.players).toEqual([
      { id: "p1", name: "Ada", seat: 0, status: "ALIVE", handSize: 2 },
      { id: "p2", name: "Bo", seat: 1, status: "ALIVE", handSize: 1 },
      { id: "p3", name: "Cy", seat: 2, status: "ELIMINATED", handSize: 0 },
    ]);
    expect(JSON.stringify(view)).not.toContain(fox.id);
  });

  it("never exposes the deck, only its size and the discard top", () => {
    const view = toPlayerView(state(), "p2");
    expect(view.deckSize).toBe(2);
    expect(view.discardTop).toEqual(createStandardCard("TRADE", 1));
    expect(JSON.stringify(view)).not.toContain("BLAST");
    expect("deck" in view).toBe(false);
  });

  it("copies the public scalars", () => {
    const view = toPlayerView(state(), "p2");
    expect(view).toMatchObject({
      gameId: "game",
      viewerId: "p2",
      phase: "PLAYING",
      version: 4,
      currentPlayerId: "p1",
      turnDirection: 1,
      turnsRemaining: 2,
      turnDeadlineAt: null,
      winnerId: null,
    });
  });

  it("gives spectators an empty hand and no prompt", () => {
    const view = toPlayerView(state(), "ghost");
    expect(view.hand).toEqual([]);
    expect(view.prompt).toEqual({ kind: "NONE" });
  });

  it("redacts recent events for the viewer", () => {
    const events: GameEvent[] = [{ type: "CARD_DRAWN", playerId: "p2", card: fox }];
    expect(toPlayerView(state(), "p1", events).recentEvents).toEqual([
      { type: "CARD_DRAWN", playerId: "p2", card: null },
    ]);
    expect(toPlayerView(state(), "p2", events).recentEvents).toEqual(events);
  });
});

describe("promptFor", () => {
  it("prompts the current player on a free turn", () => {
    expect(promptFor(state(), "p1")).toEqual({ kind: "YOUR_TURN", turnsRemaining: 2 });
    expect(promptFor(state(), "p2")).toEqual({ kind: "NONE" });
  });

  it("lets every living player who has not passed react", () => {
    const s = state({
      pending: {
        kind: "REACTION",
        play: { playerId: "p1", cardIds: [skip.id], targetPlayerId: null },
        nullifyCount: 0,
        passedBy: ["p2"],
        deadlineAt: 123,
      },
    });
    expect(promptFor(s, "p1")).toEqual({ kind: "MAY_NULLIFY", deadlineAt: 123 });
    expect(promptFor(s, "p2")).toEqual({ kind: "NONE" });
    expect(promptFor(s, "p3")).toEqual({ kind: "NONE" });
  });

  it("asks the trade target to choose a card", () => {
    const s = state({
      pending: { kind: "TRADE_RESPONSE", fromPlayerId: "p1", toPlayerId: "p2", deadlineAt: null },
    });
    expect(promptFor(s, "p2")).toEqual({
      kind: "CHOOSE_CARD_TO_GIVE",
      toPlayerId: "p1",
      deadlineAt: null,
    });
    expect(promptFor(s, "p1")).toEqual({ kind: "NONE" });
  });

  it("asks the shielded player to place the Blast", () => {
    const s = state({
      pending: { kind: "BLAST_PLACEMENT", playerId: "p1", blastCardId: "BLAST-1", deadlineAt: 9 },
    });
    expect(promptFor(s, "p1")).toEqual({ kind: "PLACE_BLAST", deckSize: 2, deadlineAt: 9 });
    expect(promptFor(s, "p2")).toEqual({ kind: "NONE" });
  });

  it("is silent outside PLAYING", () => {
    expect(promptFor(state({ phase: "FINISHED", winnerId: "p1" }), "p1")).toEqual({ kind: "NONE" });
    expect(promptFor(state({ phase: "WAITING" }), "p1")).toEqual({ kind: "NONE" });
  });
});

describe("redactEvent", () => {
  it("hides drawn cards from everyone but the drawer", () => {
    const e: GameEvent = { type: "CARD_DRAWN", playerId: "p1", card: owl };
    expect(redactEvent(e, "p1")).toBe(e);
    expect(redactEvent(e, "p2")).toEqual({ ...e, card: null });
  });

  it("hides scouted cards from everyone but the scout", () => {
    const e: GameEvent = { type: "CARDS_SCOUTED", playerId: "p1", cards: [owl, fox] };
    expect(redactEvent(e, "p1")).toBe(e);
    expect(redactEvent(e, "p2")).toEqual({ ...e, cards: [] });
  });

  it("shows transferred cards to both parties only", () => {
    const e: GameEvent = {
      type: "CARD_TRANSFERRED",
      fromPlayerId: "p2",
      toPlayerId: "p1",
      reason: "TRADE",
      card: fox,
    };
    expect(redactEvent(e, "p1")).toBe(e);
    expect(redactEvent(e, "p2")).toBe(e);
    expect(redactEvent(e, "p3")).toEqual({ ...e, card: null });
  });

  it("hides the Blast position from everyone but the placer", () => {
    const e: GameEvent = { type: "BLAST_PLACED", playerId: "p1", position: 3 };
    expect(redactEvent(e, "p1")).toBe(e);
    expect(redactEvent(e, "p2")).toEqual({ ...e, position: null });
  });

  it("passes public events through untouched", () => {
    const e: GameEvent = { type: "PLAYER_ELIMINATED", playerId: "p1" };
    expect(redactEvent(e, "p2")).toBe(e);
  });
});

describe("lobby", () => {
  it("creates a waiting game with the host in seat 0", () => {
    const s = createGame({ id: "g", rules, host: { id: "h", name: "Host" } });
    expect(s.phase).toBe("WAITING");
    expect(s.version).toBe(0);
    expect(s.players).toEqual([{ id: "h", name: "Host", seat: 0, status: "ALIVE", hand: [] }]);
    expect(s.deck).toEqual([]);
    expect(s.currentPlayerId).toBeNull();
  });

  it("seats players in join order and bumps the version", () => {
    const s0 = createGame({ id: "g", rules, host: { id: "h", name: "Host" } });
    const s1 = addPlayer(s0, { id: "a", name: "A" });
    expect(s1.ok && s1.state.players.map((p) => [p.id, p.seat])).toEqual([
      ["h", 0],
      ["a", 1],
    ]);
    expect(s1.ok && s1.state.version).toBe(1);
  });

  it("rejects duplicates, full tables and joins after start", () => {
    let s = createGame({
      id: "g",
      rules: createRules({ maxPlayers: 2, timers: null }),
      host: { id: "h", name: "H" },
    });
    expect(addPlayer(s, { id: "h", name: "Again" })).toMatchObject({
      ok: false,
      error: { code: "ALREADY_IN_GAME" },
    });
    const joined = addPlayer(s, { id: "a", name: "A" });
    if (!joined.ok) throw new Error(joined.error.code);
    s = joined.state;
    expect(addPlayer(s, { id: "b", name: "B" })).toMatchObject({
      ok: false,
      error: { code: "TOO_MANY_PLAYERS" },
    });

    const started = apply(
      s,
      { type: "START_GAME", actionId: "x", playerId: "h" },
      { rng: createRng("s"), now: 0 },
    );
    if (!started.ok) throw new Error(started.error.code);
    expect(addPlayer(started.state, { id: "c", name: "C" })).toMatchObject({
      ok: false,
      error: { code: "GAME_ALREADY_STARTED" },
    });
    expect(removePlayer(started.state, "a")).toMatchObject({
      ok: false,
      error: { code: "GAME_ALREADY_STARTED" },
    });
  });

  it("removing a player closes the seat gap", () => {
    let s = createGame({ id: "g", rules, host: { id: "h", name: "H" } });
    for (const id of ["a", "b", "c"]) {
      const r = addPlayer(s, { id, name: id });
      if (!r.ok) throw new Error(r.error.code);
      s = r.state;
    }
    const r = removePlayer(s, "a");
    expect(r.ok && r.state.players.map((p) => [p.id, p.seat])).toEqual([
      ["h", 0],
      ["b", 1],
      ["c", 2],
    ]);
    expect(removePlayer(s, "zed")).toMatchObject({ ok: false, error: { code: "UNKNOWN_PLAYER" } });
  });

  it("a game created in the lobby can be started by the engine", () => {
    const s0 = createGame({ id: "g", rules, host: { id: "h", name: "H" } });
    const r = addPlayer(s0, { id: "a", name: "A" });
    if (!r.ok) throw new Error(r.error.code);
    const started = apply(
      r.state,
      { type: "START_GAME", actionId: "x", playerId: "h" },
      { rng: createRng("s"), now: 0 },
    );
    expect(started.ok && started.state.phase).toBe("PLAYING");
    expect(started.ok && started.state.version).toBe(2);
  });
});
