import { describe, expect, it } from "vitest";
import { createCreatureCard, createStandardCard, haveUniqueIds } from "../cards/factory";
import { countKind } from "../cards/predicates";
import { createRng } from "../deck/rng";
import { DEFAULT_TIMERS, createRules } from "../rules/config";
import {
  type Card,
  type GameAction,
  type GameEvent,
  type GameEventType,
  type GameState,
  type Player,
} from "../types";
import { apply } from "./apply";
import { type ApplyResult, type EngineContext } from "./types";

/* ------------------------------------------------------------------------ */
/* Fixtures                                                                 */
/* ------------------------------------------------------------------------ */

const NO_TIMERS = createRules({ timers: null });
const WITH_TIMERS = createRules({ timers: DEFAULT_TIMERS });
const NOW = 1_000_000;

const skip = createStandardCard("SKIP", 1);
const skip2 = createStandardCard("SKIP", 2);
const strike = createStandardCard("STRIKE", 1);
const strike2 = createStandardCard("STRIKE", 2);
const rebound = createStandardCard("REBOUND", 1);
const mix = createStandardCard("MIX", 1);
const scout = createStandardCard("SCOUT", 1);
const trade = createStandardCard("TRADE", 1);
const nullify1 = createStandardCard("NULLIFY", 1);
const nullify2 = createStandardCard("NULLIFY", 2);
const shield = createStandardCard("SHIELD", 1);
const blast = createStandardCard("BLAST", 1);
const fox1 = createCreatureCard("EMBER_FOX", 1);
const fox2 = createCreatureCard("EMBER_FOX", 2);
const owl1 = createCreatureCard("STORM_OWL", 1);
const filler = (n: number): Card[] =>
  Array.from({ length: n }, (_, i) => createCreatureCard("MUD_TOAD", i + 1));

interface Setup {
  readonly hands?: Record<string, readonly Card[]>;
  readonly deck?: readonly Card[];
  readonly current?: string;
  readonly turnsRemaining?: number;
  readonly turnDirection?: 1 | -1;
  readonly players?: readonly string[];
  readonly eliminated?: readonly string[];
  readonly rules?: GameState["rules"];
  readonly pending?: GameState["pending"];
}

/** A PLAYING state with explicit hands and deck — no dealing involved. */
function playing(setup: Setup = {}): GameState {
  const ids = setup.players ?? ["p1", "p2", "p3"];
  const players: Player[] = ids.map((id, seat) => ({
    id,
    name: id.toUpperCase(),
    seat,
    status: setup.eliminated?.includes(id) ? "ELIMINATED" : "ALIVE",
    hand: setup.hands?.[id] ?? [],
  }));
  const rules = setup.rules ?? NO_TIMERS;
  return deepFreeze({
    id: "game",
    phase: "PLAYING",
    rules,
    version: 10,
    players,
    currentPlayerId: setup.current ?? ids[0] ?? null,
    turnDirection: setup.turnDirection ?? 1,
    turnsRemaining: setup.turnsRemaining ?? 1,
    deck: setup.deck ?? filler(5),
    discard: [],
    pending: setup.pending ?? null,
    turnDeadlineAt: rules.timers ? NOW + rules.timers.turnMs : null,
    winnerId: null,
  });
}

function waiting(ids: readonly string[], rules = NO_TIMERS): GameState {
  return deepFreeze({
    id: "game",
    phase: "WAITING",
    rules,
    version: 0,
    players: ids.map((id, seat) => ({ id, name: id, seat, status: "ALIVE", hand: [] })),
    currentPlayerId: null,
    turnDirection: 1,
    turnsRemaining: 0,
    deck: [],
    discard: [],
    pending: null,
    turnDeadlineAt: null,
    winnerId: null,
  });
}

/** Freezing the input makes any accidental mutation throw under strict mode. */
function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as object)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

let actionCounter = 0;
const ctx = (seed = "test"): EngineContext => ({ rng: createRng(seed), now: NOW });

function act<T extends GameAction["type"]>(
  type: T,
  playerId: string,
  extra: Omit<Extract<GameAction, { type: T }>, "type" | "playerId" | "actionId"> = {} as never,
): Extract<GameAction, { type: T }> {
  return { type, playerId, actionId: `a${++actionCounter}`, ...extra } as Extract<
    GameAction,
    { type: T }
  >;
}

function ok(result: ApplyResult): { state: GameState; events: GameEvent[] } {
  if (!result.ok)
    throw new Error(`Expected success, got ${result.error.code}: ${result.error.message}`);
  return { state: deepFreeze(result.state), events: [...result.events] };
}

function expectError(result: ApplyResult, code: string): void {
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error.code).toBe(code);
}

const types = (events: readonly GameEvent[]): GameEventType[] => events.map((e) => e.type);
const hand = (state: GameState, id: string): string[] =>
  (state.players.find((p) => p.id === id) as Player).hand.map((c) => c.id);

/** Have every living player pass so the staged play resolves. */
function passAll(state: GameState, c = ctx()): { state: GameState; events: GameEvent[] } {
  let current = state;
  const events: GameEvent[] = [];
  for (const p of state.players) {
    if (p.status !== "ALIVE") continue;
    const step = ok(apply(current, act("PASS_REACTION", p.id), c));
    current = step.state;
    events.push(...step.events);
  }
  return { state: current, events };
}

/* ------------------------------------------------------------------------ */
/* Lifecycle                                                                */
/* ------------------------------------------------------------------------ */

describe("START_GAME", () => {
  it("deals the table and gives seat 0 the first turn", () => {
    const { state, events } = ok(apply(waiting(["a", "b", "c"]), act("START_GAME", "a"), ctx()));
    expect(state.phase).toBe("PLAYING");
    expect(state.version).toBe(1);
    expect(state.currentPlayerId).toBe("a");
    expect(state.turnsRemaining).toBe(1);
    expect(state.turnDirection).toBe(1);
    expect(state.pending).toBeNull();
    for (const p of state.players) {
      expect(p.hand).toHaveLength(NO_TIMERS.initialHandSize + 1);
      expect(countKind(p.hand, "SHIELD")).toBe(1);
    }
    expect(countKind(state.deck, "BLAST")).toBe(2);
    expect(types(events)).toEqual(["GAME_STARTED", "TURN_STARTED"]);
    expect(events[0]).toEqual({ type: "GAME_STARTED", firstPlayerId: "a" });
  });

  it("arms the turn timer when timers are enabled", () => {
    const { state } = ok(apply(waiting(["a", "b"], WITH_TIMERS), act("START_GAME", "a"), ctx()));
    expect(state.turnDeadlineAt).toBe(NOW + DEFAULT_TIMERS.turnMs);
  });

  it("is reproducible from the seed", () => {
    const a = ok(apply(waiting(["a", "b"]), act("START_GAME", "a"), ctx("seed")));
    const b = ok(apply(waiting(["a", "b"]), act("START_GAME", "a"), ctx("seed")));
    expect(a.state.deck).toEqual(b.state.deck);
  });

  it("rejects bad player counts, unknown callers and double starts", () => {
    expectError(apply(waiting(["a"]), act("START_GAME", "a"), ctx()), "NOT_ENOUGH_PLAYERS");
    expectError(
      apply(waiting(["a", "b", "c", "d", "e", "f"]), act("START_GAME", "a"), ctx()),
      "TOO_MANY_PLAYERS",
    );
    expectError(apply(waiting(["a", "b"]), act("START_GAME", "zed"), ctx()), "UNKNOWN_PLAYER");
    expectError(apply(playing(), act("START_GAME", "p1"), ctx()), "GAME_ALREADY_STARTED");
  });

  it("rejects play before the game starts and after it ends", () => {
    expectError(apply(waiting(["a", "b"]), act("DRAW_CARD", "a"), ctx()), "GAME_NOT_STARTED");
    const finished: GameState = deepFreeze({ ...playing(), phase: "FINISHED", winnerId: "p1" });
    expectError(apply(finished, act("DRAW_CARD", "p1"), ctx()), "GAME_FINISHED");
  });
});

/* ------------------------------------------------------------------------ */
/* Playing cards                                                            */
/* ------------------------------------------------------------------------ */

describe("PLAY_CARD", () => {
  it("stages the card, moves it to discard and opens the reaction window", () => {
    const start = playing({ hands: { p1: [skip, fox1] } });
    const { state, events } = ok(apply(start, act("PLAY_CARD", "p1", { cardId: skip.id }), ctx()));
    expect(hand(state, "p1")).toEqual([fox1.id]);
    expect(state.discard).toEqual([skip]);
    expect(state.pending).toEqual({
      kind: "REACTION",
      play: { playerId: "p1", cardIds: [skip.id], targetPlayerId: null },
      nullifyCount: 0,
      passedBy: [],
      deadlineAt: null,
    });
    expect(state.currentPlayerId).toBe("p1"); // nothing resolved yet
    expect(events).toEqual([
      { type: "CARD_PLAYED", playerId: "p1", cards: [skip], targetPlayerId: null },
      { type: "REACTION_OPENED", deadlineAt: null },
    ]);
  });

  it("stamps a reaction deadline when timers are on", () => {
    const start = playing({ hands: { p1: [skip] }, rules: WITH_TIMERS });
    const { state } = ok(apply(start, act("PLAY_CARD", "p1", { cardId: skip.id }), ctx()));
    expect(state.pending?.deadlineAt).toBe(NOW + DEFAULT_TIMERS.reactionMs);
  });

  it("validates turn, hand, playability and pending state", () => {
    const start = playing({ hands: { p1: [skip, nullify1, fox1, shield], p2: [skip2] } });
    expectError(apply(start, act("PLAY_CARD", "p2", { cardId: skip2.id }), ctx()), "NOT_YOUR_TURN");
    expectError(
      apply(start, act("PLAY_CARD", "p1", { cardId: "SKIP-9" }), ctx()),
      "CARD_NOT_IN_HAND",
    );
    expectError(
      apply(start, act("PLAY_CARD", "p1", { cardId: nullify1.id }), ctx()),
      "CARD_NOT_PLAYABLE",
    );
    expectError(
      apply(start, act("PLAY_CARD", "p1", { cardId: fox1.id }), ctx()),
      "CARD_NOT_PLAYABLE",
    );
    expectError(
      apply(start, act("PLAY_CARD", "p1", { cardId: shield.id }), ctx()),
      "CARD_NOT_PLAYABLE",
    );
    expectError(
      apply(start, act("PLAY_CARD", "zed", { cardId: skip.id }), ctx()),
      "UNKNOWN_PLAYER",
    );

    const staged = ok(apply(start, act("PLAY_CARD", "p1", { cardId: skip.id }), ctx())).state;
    expectError(
      apply(staged, act("PLAY_CARD", "p1", { cardId: fox1.id }), ctx()),
      "ACTION_NOT_ALLOWED_NOW",
    );
    expectError(apply(staged, act("DRAW_CARD", "p1"), ctx()), "ACTION_NOT_ALLOWED_NOW");
  });

  it("rejects eliminated players", () => {
    const start = playing({ hands: { p2: [skip] }, eliminated: ["p2"] });
    expectError(
      apply(start, act("PLAY_CARD", "p2", { cardId: skip.id }), ctx()),
      "PLAYER_ELIMINATED",
    );
  });

  it("enforces targets on Trade", () => {
    const start = playing({ hands: { p1: [trade] }, eliminated: ["p3"] });
    expectError(
      apply(start, act("PLAY_CARD", "p1", { cardId: trade.id }), ctx()),
      "TARGET_REQUIRED",
    );
    expectError(
      apply(start, act("PLAY_CARD", "p1", { cardId: trade.id, targetPlayerId: "p1" }), ctx()),
      "INVALID_TARGET",
    );
    expectError(
      apply(start, act("PLAY_CARD", "p1", { cardId: trade.id, targetPlayerId: "p3" }), ctx()),
      "INVALID_TARGET",
    );
    expectError(
      apply(start, act("PLAY_CARD", "p1", { cardId: trade.id, targetPlayerId: "nobody" }), ctx()),
      "INVALID_TARGET",
    );
    const { state } = ok(
      apply(start, act("PLAY_CARD", "p1", { cardId: trade.id, targetPlayerId: "p2" }), ctx()),
    );
    expect(state.pending?.kind === "REACTION" && state.pending.play.targetPlayerId).toBe("p2");
  });

  it("ignores a target on cards that do not take one", () => {
    const start = playing({ hands: { p1: [skip] } });
    const { state } = ok(
      apply(start, act("PLAY_CARD", "p1", { cardId: skip.id, targetPlayerId: "p2" }), ctx()),
    );
    expect(state.pending?.kind === "REACTION" && state.pending.play.targetPlayerId).toBeNull();
  });
});

describe("PLAY_PAIR", () => {
  it("stages a matching pair with its target", () => {
    const start = playing({ hands: { p1: [fox1, fox2, skip], p2: [owl1] } });
    const { state, events } = ok(
      apply(
        start,
        act("PLAY_PAIR", "p1", { cardIds: [fox1.id, fox2.id], targetPlayerId: "p2" }),
        ctx(),
      ),
    );
    expect(hand(state, "p1")).toEqual([skip.id]);
    expect(state.discard).toEqual([fox1, fox2]);
    expect(events[0]).toEqual({
      type: "CARD_PLAYED",
      playerId: "p1",
      cards: [fox1, fox2],
      targetPlayerId: "p2",
    });
  });

  it("rejects non-pairs, missing cards and bad targets", () => {
    const start = playing({ hands: { p1: [fox1, owl1, skip] } });
    expectError(
      apply(
        start,
        act("PLAY_PAIR", "p1", { cardIds: [fox1.id, owl1.id], targetPlayerId: "p2" }),
        ctx(),
      ),
      "NOT_A_PAIR",
    );
    expectError(
      apply(
        start,
        act("PLAY_PAIR", "p1", { cardIds: [fox1.id, fox1.id], targetPlayerId: "p2" }),
        ctx(),
      ),
      "NOT_A_PAIR",
    );
    expectError(
      apply(
        start,
        act("PLAY_PAIR", "p1", { cardIds: [fox1.id, fox2.id], targetPlayerId: "p2" }),
        ctx(),
      ),
      "CARD_NOT_IN_HAND",
    );
    expectError(
      apply(
        start,
        act("PLAY_PAIR", "p1", { cardIds: [skip.id, skip.id], targetPlayerId: "p2" }),
        ctx(),
      ),
      "NOT_A_PAIR",
    );
    const pair = playing({ hands: { p1: [fox1, fox2] } });
    expectError(
      apply(
        pair,
        act("PLAY_PAIR", "p1", { cardIds: [fox1.id, fox2.id], targetPlayerId: "p1" }),
        ctx(),
      ),
      "INVALID_TARGET",
    );
  });
});

/* ------------------------------------------------------------------------ */
/* Reaction window                                                          */
/* ------------------------------------------------------------------------ */

describe("reaction window", () => {
  const staged = () =>
    ok(
      apply(
        playing({ hands: { p1: [skip], p2: [nullify1], p3: [nullify2] } }),
        act("PLAY_CARD", "p1", { cardId: skip.id }),
        ctx(),
      ),
    ).state;

  it("resolves once every living player has passed", () => {
    const s1 = ok(apply(staged(), act("PASS_REACTION", "p1"), ctx()));
    expect(s1.events).toEqual([]);
    expect(s1.state.pending?.kind === "REACTION" && s1.state.pending.passedBy).toEqual(["p1"]);
    const s2 = ok(apply(s1.state, act("PASS_REACTION", "p3"), ctx()));
    expect(s2.state.pending?.kind).toBe("REACTION");
    const s3 = ok(apply(s2.state, act("PASS_REACTION", "p2"), ctx()));
    expect(s3.state.pending).toBeNull();
    expect(types(s3.events)).toEqual(["PLAY_RESOLVED", "TURN_SKIPPED", "TURN_STARTED"]);
    expect(s3.state.currentPlayerId).toBe("p2");
  });

  it("does not count eliminated players as needing to pass", () => {
    const start = playing({ hands: { p1: [skip] }, eliminated: ["p3"] });
    const s = ok(apply(start, act("PLAY_CARD", "p1", { cardId: skip.id }), ctx())).state;
    const s1 = ok(apply(s, act("PASS_REACTION", "p1"), ctx())).state;
    const s2 = ok(apply(s1, act("PASS_REACTION", "p2"), ctx())).state;
    expect(s2.pending).toBeNull();
    expect(s2.currentPlayerId).toBe("p2");
  });

  it("rejects passing twice, passing with nothing pending, and eliminated passers", () => {
    const s1 = ok(apply(staged(), act("PASS_REACTION", "p1"), ctx())).state;
    expectError(apply(s1, act("PASS_REACTION", "p1"), ctx()), "ALREADY_PASSED");
    expectError(apply(playing(), act("PASS_REACTION", "p1"), ctx()), "NO_REACTION_PENDING");
    const withDead = playing({ hands: { p1: [skip] }, eliminated: ["p3"] });
    const s = ok(apply(withDead, act("PLAY_CARD", "p1", { cardId: skip.id }), ctx())).state;
    expectError(apply(s, act("PASS_REACTION", "p3"), ctx()), "PLAYER_ELIMINATED");
  });

  it("a single Nullify cancels the play and the turn continues", () => {
    const s1 = ok(apply(staged(), act("PLAY_NULLIFY", "p2", { cardId: nullify1.id }), ctx()));
    expect(types(s1.events)).toEqual(["NULLIFY_PLAYED", "REACTION_OPENED"]);
    expect(s1.state.pending?.kind === "REACTION" && s1.state.pending.nullifyCount).toBe(1);
    expect(hand(s1.state, "p2")).toEqual([]);
    expect(s1.state.discard.map((c) => c.id)).toEqual([skip.id, nullify1.id]);

    const done = passAll(s1.state);
    expect(types(done.events)).toEqual(["PLAY_CANCELLED"]);
    expect(done.state.pending).toBeNull();
    expect(done.state.currentPlayerId).toBe("p1"); // still p1's turn, must draw
    expect(done.state.discard.map((c) => c.id)).toEqual([skip.id, nullify1.id]);

    const drawn = ok(apply(done.state, act("DRAW_CARD", "p1"), ctx()));
    expect(drawn.state.currentPlayerId).toBe("p2");
  });

  it("a Nullify on a Nullify lets the original play resolve", () => {
    const s1 = ok(apply(staged(), act("PLAY_NULLIFY", "p2", { cardId: nullify1.id }), ctx())).state;
    const s2 = ok(apply(s1, act("PLAY_NULLIFY", "p3", { cardId: nullify2.id }), ctx())).state;
    expect(s2.pending?.kind === "REACTION" && s2.pending.nullifyCount).toBe(2);
    const done = passAll(s2);
    expect(types(done.events)).toEqual(["PLAY_RESOLVED", "TURN_SKIPPED", "TURN_STARTED"]);
  });

  it("a Nullify resets the passes and the deadline", () => {
    const start = playing({ hands: { p1: [skip], p2: [nullify1] }, rules: WITH_TIMERS });
    const s = ok(apply(start, act("PLAY_CARD", "p1", { cardId: skip.id }), ctx())).state;
    const passed = ok(apply(s, act("PASS_REACTION", "p1"), ctx())).state;
    const later = { rng: createRng("x"), now: NOW + 3_000 };
    const nulled = ok(
      apply(passed, act("PLAY_NULLIFY", "p2", { cardId: nullify1.id }), later),
    ).state;
    expect(nulled.pending?.kind === "REACTION" && nulled.pending.passedBy).toEqual([]);
    expect(nulled.pending?.deadlineAt).toBe(NOW + 3_000 + DEFAULT_TIMERS.reactionMs);
  });

  it("the player who played the card may Nullify it themselves", () => {
    const start = playing({ hands: { p1: [skip, nullify1] } });
    const s = ok(apply(start, act("PLAY_CARD", "p1", { cardId: skip.id }), ctx())).state;
    const s1 = ok(apply(s, act("PLAY_NULLIFY", "p1", { cardId: nullify1.id }), ctx())).state;
    expect(s1.pending?.kind === "REACTION" && s1.pending.nullifyCount).toBe(1);
  });

  it("validates Nullify plays", () => {
    expectError(
      apply(
        playing({ hands: { p2: [nullify1] } }),
        act("PLAY_NULLIFY", "p2", { cardId: nullify1.id }),
        ctx(),
      ),
      "NO_REACTION_PENDING",
    );
    const s = staged();
    expectError(
      apply(s, act("PLAY_NULLIFY", "p2", { cardId: "NULLIFY-9" }), ctx()),
      "CARD_NOT_IN_HAND",
    );
    const withSkip = ok(
      apply(
        playing({ hands: { p1: [skip, skip2] } }),
        act("PLAY_CARD", "p1", { cardId: skip.id }),
        ctx(),
      ),
    ).state;
    expectError(
      apply(withSkip, act("PLAY_NULLIFY", "p1", { cardId: skip2.id }), ctx()),
      "CARD_NOT_PLAYABLE",
    );
  });
});

/* ------------------------------------------------------------------------ */
/* Card effects                                                             */
/* ------------------------------------------------------------------------ */

describe("card effects", () => {
  function resolve(setup: Setup, action: GameAction, seed = "fx") {
    const staged = ok(apply(playing(setup), action, ctx(seed))).state;
    return passAll(staged, ctx(seed));
  }

  it("Skip ends the turn without drawing", () => {
    const { state } = resolve(
      { hands: { p1: [skip] } },
      act("PLAY_CARD", "p1", { cardId: skip.id }),
    );
    expect(state.currentPlayerId).toBe("p2");
    expect(state.deck).toHaveLength(5);
    expect(hand(state, "p1")).toEqual([]);
  });

  it("Skip uses up one owed turn", () => {
    const { state } = resolve(
      { hands: { p1: [skip] }, turnsRemaining: 2 },
      act("PLAY_CARD", "p1", { cardId: skip.id }),
    );
    expect(state.currentPlayerId).toBe("p1");
    expect(state.turnsRemaining).toBe(1);
  });

  it("Strike makes the next player take two turns", () => {
    const { state, events } = resolve(
      { hands: { p1: [strike] } },
      act("PLAY_CARD", "p1", { cardId: strike.id }),
    );
    expect(events).toContainEqual({ type: "STRIKE_LANDED", targetPlayerId: "p2", turnsOwed: 2 });
    expect(state.currentPlayerId).toBe("p2");
    expect(state.turnsRemaining).toBe(2);
  });

  it("Strike chains: a struck player passes on all owed turns plus two", () => {
    const first = resolve(
      { hands: { p1: [strike], p2: [strike2] } },
      act("PLAY_CARD", "p1", { cardId: strike.id }),
    ).state;
    const second = passAll(
      ok(apply(first, act("PLAY_CARD", "p2", { cardId: strike2.id }), ctx())).state,
    );
    expect(second.events).toContainEqual({
      type: "STRIKE_LANDED",
      targetPlayerId: "p3",
      turnsOwed: 4,
    });
    expect(second.state.currentPlayerId).toBe("p3");
    expect(second.state.turnsRemaining).toBe(4);
  });

  it("Strike after finishing the first owed turn only passes on two", () => {
    const { state } = resolve(
      { hands: { p1: [strike] }, turnsRemaining: 1 },
      act("PLAY_CARD", "p1", { cardId: strike.id }),
    );
    expect(state.turnsRemaining).toBe(2);
  });

  it("Rebound reverses direction and ends the turn", () => {
    const { state, events } = resolve(
      { hands: { p2: [rebound] }, current: "p2" },
      act("PLAY_CARD", "p2", { cardId: rebound.id }),
    );
    expect(events).toContainEqual({ type: "DIRECTION_REVERSED", direction: -1 });
    expect(state.turnDirection).toBe(-1);
    expect(state.currentPlayerId).toBe("p1");
  });

  it("direction wraps around the table both ways", () => {
    const back = resolve(
      { hands: { p1: [rebound] }, current: "p1" },
      act("PLAY_CARD", "p1", { cardId: rebound.id }),
    ).state;
    expect(back.currentPlayerId).toBe("p3");
  });

  it("Mix reshuffles the deck without losing cards", () => {
    const deck = filler(12);
    const { state, events } = resolve(
      { hands: { p1: [mix] }, deck },
      act("PLAY_CARD", "p1", { cardId: mix.id }),
      "mix",
    );
    expect(events).toContainEqual({ type: "DECK_SHUFFLED", playerId: "p1" });
    expect(state.deck).toHaveLength(12);
    expect(state.deck.map((c) => c.id).sort()).toEqual(deck.map((c) => c.id).sort());
    expect(state.deck.map((c) => c.id)).not.toEqual(deck.map((c) => c.id));
    expect(state.currentPlayerId).toBe("p1"); // turn continues
    expect(state.pending).toBeNull();
  });

  it("Scout reveals the top cards to the scout only (via events)", () => {
    const deck = filler(5);
    const { state, events } = resolve(
      { hands: { p1: [scout] }, deck },
      act("PLAY_CARD", "p1", { cardId: scout.id }),
    );
    expect(events).toContainEqual({
      type: "CARDS_SCOUTED",
      playerId: "p1",
      cards: deck.slice(0, 3),
    });
    expect(state.deck).toEqual(deck);
    expect(state.currentPlayerId).toBe("p1");
  });

  it("Trade asks the target for a card, then continues the initiator's turn", () => {
    const { state, events } = resolve(
      { hands: { p1: [trade], p2: [owl1, skip2] } },
      act("PLAY_CARD", "p1", { cardId: trade.id, targetPlayerId: "p2" }),
    );
    expect(events).toContainEqual({
      type: "TRADE_REQUESTED",
      fromPlayerId: "p1",
      toPlayerId: "p2",
    });
    expect(state.pending).toEqual({
      kind: "TRADE_RESPONSE",
      fromPlayerId: "p1",
      toPlayerId: "p2",
      deadlineAt: null,
    });

    expectError(
      apply(state, act("GIVE_CARD", "p1", { cardId: owl1.id }), ctx()),
      "ACTION_NOT_ALLOWED_NOW",
    );
    expectError(
      apply(state, act("GIVE_CARD", "p3", { cardId: owl1.id }), ctx()),
      "ACTION_NOT_ALLOWED_NOW",
    );
    expectError(
      apply(state, act("GIVE_CARD", "p2", { cardId: "SKIP-9" }), ctx()),
      "CARD_NOT_IN_HAND",
    );
    expectError(apply(state, act("DRAW_CARD", "p1"), ctx()), "ACTION_NOT_ALLOWED_NOW");

    const given = ok(apply(state, act("GIVE_CARD", "p2", { cardId: skip2.id }), ctx()));
    expect(given.events).toEqual([
      {
        type: "CARD_TRANSFERRED",
        fromPlayerId: "p2",
        toPlayerId: "p1",
        reason: "TRADE",
        card: skip2,
      },
    ]);
    expect(hand(given.state, "p1")).toEqual([skip2.id]);
    expect(hand(given.state, "p2")).toEqual([owl1.id]);
    expect(given.state.pending).toBeNull();
    expect(given.state.currentPlayerId).toBe("p1");
  });

  it("Trade against an empty hand resolves with no effect", () => {
    const { state, events } = resolve(
      { hands: { p1: [trade], p2: [] } },
      act("PLAY_CARD", "p1", { cardId: trade.id, targetPlayerId: "p2" }),
    );
    expect(types(events)).toEqual(["PLAY_RESOLVED"]);
    expect(state.pending).toBeNull();
  });

  it("GIVE_CARD is rejected when no trade is pending", () => {
    expectError(
      apply(playing({ hands: { p2: [owl1] } }), act("GIVE_CARD", "p2", { cardId: owl1.id }), ctx()),
      "ACTION_NOT_ALLOWED_NOW",
    );
  });

  it("a creature pair steals a random card", () => {
    const { state, events } = resolve(
      { hands: { p1: [fox1, fox2], p2: [owl1, skip2, mix] } },
      act("PLAY_PAIR", "p1", { cardIds: [fox1.id, fox2.id], targetPlayerId: "p2" }),
      "steal",
    );
    const transfer = events.find((e) => e.type === "CARD_TRANSFERRED");
    expect(transfer).toMatchObject({ fromPlayerId: "p2", toPlayerId: "p1", reason: "PAIR_STEAL" });
    const stolen = transfer?.type === "CARD_TRANSFERRED" ? transfer.card : null;
    expect(stolen).not.toBeNull();
    expect(hand(state, "p1")).toEqual([stolen?.id]);
    expect(hand(state, "p2")).toHaveLength(2);
    expect(state.currentPlayerId).toBe("p1");
  });

  it("a creature pair against an empty hand has no effect", () => {
    const { events } = resolve(
      { hands: { p1: [fox1, fox2], p2: [] } },
      act("PLAY_PAIR", "p1", { cardIds: [fox1.id, fox2.id], targetPlayerId: "p2" }),
    );
    expect(types(events)).toEqual(["PLAY_RESOLVED"]);
  });
});

/* ------------------------------------------------------------------------ */
/* Drawing, Blasts, elimination                                             */
/* ------------------------------------------------------------------------ */

describe("DRAW_CARD", () => {
  it("adds a safe card to the hand and passes the turn", () => {
    const deck = [owl1, ...filler(3)];
    const { state, events } = ok(apply(playing({ deck }), act("DRAW_CARD", "p1"), ctx()));
    expect(hand(state, "p1")).toEqual([owl1.id]);
    expect(state.deck).toEqual(filler(3));
    expect(events).toEqual([
      { type: "CARD_DRAWN", playerId: "p1", card: owl1 },
      { type: "TURN_STARTED", playerId: "p2", turnsRemaining: 1 },
    ]);
    expect(state.currentPlayerId).toBe("p2");
    expect(state.version).toBe(11);
  });

  it("consumes owed turns one draw at a time", () => {
    const s1 = ok(apply(playing({ turnsRemaining: 2 }), act("DRAW_CARD", "p1"), ctx())).state;
    expect(s1.currentPlayerId).toBe("p1");
    expect(s1.turnsRemaining).toBe(1);
    const s2 = ok(apply(s1, act("DRAW_CARD", "p1"), ctx())).state;
    expect(s2.currentPlayerId).toBe("p2");
    expect(s2.turnsRemaining).toBe(1);
  });

  it("skips eliminated players when passing the turn", () => {
    const { state } = ok(apply(playing({ eliminated: ["p2"] }), act("DRAW_CARD", "p1"), ctx()));
    expect(state.currentPlayerId).toBe("p3");
  });

  it("rejects an empty deck instead of crashing", () => {
    expectError(
      apply(playing({ deck: [] }), act("DRAW_CARD", "p1"), ctx()),
      "ACTION_NOT_ALLOWED_NOW",
    );
  });

  it("a Blast with a Shield in hand asks for placement, then ends the turn", () => {
    const start = playing({
      hands: { p1: [shield, owl1] },
      deck: [blast, ...filler(2)],
      rules: WITH_TIMERS,
    });
    const { state, events } = ok(apply(start, act("DRAW_CARD", "p1"), ctx()));
    expect(types(events)).toEqual(["BLAST_DRAWN", "SHIELD_USED"]);
    expect(hand(state, "p1")).toEqual([owl1.id]);
    expect(state.discard).toEqual([shield]);
    expect(state.deck).toEqual(filler(2));
    expect(state.pending).toEqual({
      kind: "BLAST_PLACEMENT",
      playerId: "p1",
      blastCardId: blast.id,
      deadlineAt: NOW + DEFAULT_TIMERS.blastPlacementMs,
    });
    expect(state.currentPlayerId).toBe("p1");

    expectError(
      apply(state, act("PLACE_BLAST", "p2", { position: 0 }), ctx()),
      "ACTION_NOT_ALLOWED_NOW",
    );
    expectError(apply(state, act("PLACE_BLAST", "p1", { position: 3 }), ctx()), "INVALID_POSITION");
    expectError(
      apply(state, act("PLACE_BLAST", "p1", { position: -1 }), ctx()),
      "INVALID_POSITION",
    );
    expectError(apply(state, act("DRAW_CARD", "p1"), ctx()), "ACTION_NOT_ALLOWED_NOW");

    const placed = ok(apply(state, act("PLACE_BLAST", "p1", { position: 2 }), ctx()));
    expect(placed.state.deck.map((c) => c.id)).toEqual([...filler(2).map((c) => c.id), blast.id]);
    expect(types(placed.events)).toEqual(["BLAST_PLACED", "TURN_STARTED"]);
    expect(placed.state.pending).toBeNull();
    expect(placed.state.currentPlayerId).toBe("p2");
  });

  it("PLACE_BLAST is rejected when nothing is pending", () => {
    expectError(
      apply(playing(), act("PLACE_BLAST", "p1", { position: 0 }), ctx()),
      "ACTION_NOT_ALLOWED_NOW",
    );
  });

  it("a Blast without a Shield eliminates the player and discards their hand", () => {
    const start = playing({ hands: { p1: [owl1, skip] }, deck: [blast, ...filler(2)] });
    const { state, events } = ok(apply(start, act("DRAW_CARD", "p1"), ctx()));
    expect(types(events)).toEqual(["BLAST_DRAWN", "PLAYER_ELIMINATED", "TURN_STARTED"]);
    const p1 = state.players.find((p) => p.id === "p1") as Player;
    expect(p1.status).toBe("ELIMINATED");
    expect(p1.hand).toEqual([]);
    expect(state.discard).toEqual([owl1, skip, blast]);
    expect(state.currentPlayerId).toBe("p2");
    expect(state.phase).toBe("PLAYING");
  });

  it("owed turns die with the eliminated player", () => {
    const start = playing({ deck: [blast, ...filler(2)], turnsRemaining: 3 });
    const { state } = ok(apply(start, act("DRAW_CARD", "p1"), ctx()));
    expect(state.currentPlayerId).toBe("p2");
    expect(state.turnsRemaining).toBe(1);
  });

  it("the game ends when one player remains", () => {
    const start = playing({ deck: [blast, ...filler(2)], eliminated: ["p3"] });
    const { state, events } = ok(apply(start, act("DRAW_CARD", "p1"), ctx()));
    expect(types(events)).toEqual(["BLAST_DRAWN", "PLAYER_ELIMINATED", "GAME_FINISHED"]);
    expect(state.phase).toBe("FINISHED");
    expect(state.winnerId).toBe("p2");
    expect(state.currentPlayerId).toBeNull();
    expect(state.pending).toBeNull();
    expect(state.turnDeadlineAt).toBeNull();
    expectError(apply(state, act("DRAW_CARD", "p2"), ctx()), "GAME_FINISHED");
  });
});

/* ------------------------------------------------------------------------ */
/* Timeouts                                                                 */
/* ------------------------------------------------------------------------ */

describe("TIMEOUT", () => {
  const timeout = (now: number) => act("TIMEOUT", "server", { now });

  it("is rejected when timers are disabled", () => {
    expectError(apply(playing(), timeout(NOW + 999_999), ctx()), "ACTION_NOT_ALLOWED_NOW");
  });

  it("is rejected before the deadline", () => {
    const start = playing({ rules: WITH_TIMERS });
    expectError(
      apply(start, timeout(NOW + DEFAULT_TIMERS.turnMs - 1), ctx()),
      "ACTION_NOT_ALLOWED_NOW",
    );
  });

  it("turn timeout draws for the current player", () => {
    const start = playing({ rules: WITH_TIMERS, deck: [owl1, ...filler(2)] });
    const { state, events } = ok(apply(start, timeout(NOW + DEFAULT_TIMERS.turnMs), ctx()));
    expect(types(events)).toEqual(["TIMED_OUT", "CARD_DRAWN", "TURN_STARTED"]);
    expect(events[0]).toEqual({ type: "TIMED_OUT", playerId: "p1", what: "TURN" });
    expect(hand(state, "p1")).toEqual([owl1.id]);
    expect(state.currentPlayerId).toBe("p2");
    expect(state.turnDeadlineAt).toBe(NOW + DEFAULT_TIMERS.turnMs);
  });

  it("reaction timeout resolves the stack", () => {
    const start = playing({ rules: WITH_TIMERS, hands: { p1: [skip] } });
    const staged = ok(apply(start, act("PLAY_CARD", "p1", { cardId: skip.id }), ctx())).state;
    expectError(apply(staged, timeout(NOW + 1), ctx()), "ACTION_NOT_ALLOWED_NOW");
    const { state, events } = ok(apply(staged, timeout(NOW + DEFAULT_TIMERS.reactionMs), ctx()));
    expect(types(events)).toEqual(["TIMED_OUT", "PLAY_RESOLVED", "TURN_SKIPPED", "TURN_STARTED"]);
    expect(events[0]).toEqual({ type: "TIMED_OUT", playerId: "p1", what: "REACTION" });
    expect(state.currentPlayerId).toBe("p2");
  });

  it("trade timeout gives a random card", () => {
    const start = playing({ rules: WITH_TIMERS, hands: { p1: [trade], p2: [owl1, skip2] } });
    const staged = ok(
      apply(start, act("PLAY_CARD", "p1", { cardId: trade.id, targetPlayerId: "p2" }), ctx()),
    ).state;
    const asked = ok(apply(staged, timeout(NOW + DEFAULT_TIMERS.reactionMs), ctx())).state;
    expect(asked.pending?.kind).toBe("TRADE_RESPONSE");
    const { state, events } = ok(
      apply(asked, timeout(NOW + DEFAULT_TIMERS.tradeResponseMs), ctx()),
    );
    expect(types(events)).toEqual(["TIMED_OUT", "CARD_TRANSFERRED"]);
    expect(events[0]).toEqual({ type: "TIMED_OUT", playerId: "p2", what: "TRADE" });
    expect(hand(state, "p1")).toHaveLength(1);
    expect(hand(state, "p2")).toHaveLength(1);
    expect(state.pending).toBeNull();
  });

  it("placement timeout inserts the Blast somewhere random", () => {
    const start = playing({
      rules: WITH_TIMERS,
      hands: { p1: [shield] },
      deck: [blast, ...filler(4)],
    });
    const pendingPlacement = ok(apply(start, act("DRAW_CARD", "p1"), ctx())).state;
    const { state, events } = ok(
      apply(pendingPlacement, timeout(NOW + DEFAULT_TIMERS.blastPlacementMs), ctx()),
    );
    expect(types(events)).toEqual(["TIMED_OUT", "BLAST_PLACED", "TURN_STARTED"]);
    expect(countKind(state.deck, "BLAST")).toBe(1);
    expect(state.deck).toHaveLength(5);
    expect(state.currentPlayerId).toBe("p2");
  });

  it("is rejected outside PLAYING", () => {
    expectError(
      apply(waiting(["a", "b"], WITH_TIMERS), timeout(NOW + 999_999), ctx()),
      "GAME_NOT_STARTED",
    );
  });
});

/* ------------------------------------------------------------------------ */
/* Invariants                                                               */
/* ------------------------------------------------------------------------ */

describe("engine invariants", () => {
  it("never mutates the input state and bumps the version on success only", () => {
    const start = playing({ hands: { p1: [skip] } });
    const snapshot = JSON.stringify(start);
    const good = apply(start, act("PLAY_CARD", "p1", { cardId: skip.id }), ctx());
    const bad = apply(start, act("PLAY_CARD", "p2", { cardId: skip.id }), ctx());
    expect(JSON.stringify(start)).toBe(snapshot);
    expect(good.ok && good.state.version).toBe(11);
    expect(bad.ok).toBe(false);
  });

  it("is deterministic for the same seed", () => {
    const start = playing({ hands: { p1: [mix] }, deck: filler(15) });
    const a = passAll(
      ok(apply(start, act("PLAY_CARD", "p1", { cardId: mix.id }), ctx("d"))).state,
      ctx("d"),
    );
    const b = passAll(
      ok(apply(start, act("PLAY_CARD", "p1", { cardId: mix.id }), ctx("d"))).state,
      ctx("d"),
    );
    expect(a.state).toEqual(b.state);
  });

  it.each([2, 3, 4, 5])("plays a full random %i-player game to completion", (n) => {
    const ids = Array.from({ length: n }, (_, i) => `p${i + 1}`);
    let state = ok(apply(waiting(ids), act("START_GAME", "p1"), ctx(`deal-${n}`))).state;
    const totalCards = countAll(state);
    const rng = createRng(`play-${n}`);
    const c: EngineContext = { rng, now: NOW };

    let steps = 0;
    while (state.phase === "PLAYING") {
      if (++steps > 5_000) throw new Error("game did not terminate");
      const action = chooseAction(state, rng);
      const result = apply(state, action, c);
      if (!result.ok) throw new Error(`${action.type} by ${action.playerId}: ${result.error.code}`);
      state = deepFreeze(result.state);

      expect(countAll(state)).toBe(totalCards);
      expect(haveUniqueIds(allCards(state))).toBe(true);
      expect(state.players.every((p) => p.status === "ALIVE" || p.hand.length === 0)).toBe(true);
      if (state.currentPlayerId) {
        expect(state.players.find((p) => p.id === state.currentPlayerId)?.status).toBe("ALIVE");
        expect(state.turnsRemaining).toBeGreaterThanOrEqual(1);
      }
    }
    expect(state.winnerId).not.toBeNull();
    expect(state.players.filter((p) => p.status === "ALIVE").map((p) => p.id)).toEqual([
      state.winnerId,
    ]);
    expect(state.version).toBe(1 + steps);
  });
});

/** Every physical card, including a Blast held aside while its placement is pending. */
function allCards(state: GameState): Card[] {
  const held: Card[] =
    state.pending?.kind === "BLAST_PLACEMENT"
      ? [{ id: state.pending.blastCardId, kind: "BLAST" }]
      : [];
  return [...state.players.flatMap((p) => p.hand), ...state.deck, ...state.discard, ...held];
}

function countAll(state: GameState): number {
  return allCards(state).length;
}

/** A simple random policy that only ever proposes legal actions. */
function chooseAction(state: GameState, rng: ReturnType<typeof createRng>): GameAction {
  const pending = state.pending;
  if (pending?.kind === "REACTION") {
    const candidates = state.players.filter(
      (p) => p.status === "ALIVE" && !pending.passedBy.includes(p.id),
    );
    const who = rng.pick(candidates);
    const nullify = who.hand.find((c) => c.kind === "NULLIFY");
    if (nullify && rng.next() < 0.3) return act("PLAY_NULLIFY", who.id, { cardId: nullify.id });
    return act("PASS_REACTION", who.id);
  }
  if (pending?.kind === "TRADE_RESPONSE") {
    const giver = state.players.find((p) => p.id === pending.toPlayerId) as Player;
    return act("GIVE_CARD", giver.id, { cardId: rng.pick(giver.hand).id });
  }
  if (pending?.kind === "BLAST_PLACEMENT") {
    return act("PLACE_BLAST", pending.playerId, { position: rng.int(state.deck.length + 1) });
  }

  const me = state.players.find((p) => p.id === state.currentPlayerId) as Player;
  const others = state.players.filter((p) => p.status === "ALIVE" && p.id !== me.id);
  if (rng.next() < 0.5) {
    const playable = me.hand.filter(
      (c) => !["BLAST", "SHIELD", "NULLIFY", "CREATURE"].includes(c.kind),
    );
    if (playable.length > 0) {
      const card = rng.pick(playable);
      if (card.kind === "TRADE") {
        return act("PLAY_CARD", me.id, { cardId: card.id, targetPlayerId: rng.pick(others).id });
      }
      return act("PLAY_CARD", me.id, { cardId: card.id });
    }
    const creatures = me.hand.filter((c) => c.kind === "CREATURE");
    for (const a of creatures) {
      const b = creatures.find(
        (x) => x.id !== a.id && x.kind === "CREATURE" && x.species === a.species,
      );
      if (b)
        return act("PLAY_PAIR", me.id, {
          cardIds: [a.id, b.id],
          targetPlayerId: rng.pick(others).id,
        });
    }
  }
  return act("DRAW_CARD", me.id);
}
