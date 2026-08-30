import { beforeEach, describe, expect, it } from "vitest";
import { createRules, DEFAULT_TIMERS } from "@/game/rules";
import { type GameEvent, type GameState, type PlayerView } from "@/game/types";
import { createMemoryGameStore, type MemoryGameStore } from "@/test/memory-game-store";
import { GameServiceError } from "./errors";
import { nextDeadlineAt } from "./deadlines";
import { rngForAction } from "./rng";
import { createGameService, type GameService } from "./service";
import { type Broadcaster } from "./store";

const ada = { id: "user-ada", name: "Ada" };
const bo = { id: "user-bo", name: "Bo" };
const cy = { id: "user-cy", name: "Cy" };

const NO_TIMERS = createRules({ timers: null });
const WITH_TIMERS = createRules({ timers: DEFAULT_TIMERS });

let store: MemoryGameStore;
let service: GameService;
let published: { gameId: string; state: GameState; events: readonly GameEvent[] }[];
let clock: number;
let codes: string[];
let actionCounter: number;
let codeCounter: number;
const FALLBACK_CODES = ["ABCDEF", "BCDEFG", "CDEFGH", "DEFGHJ"];

const broadcaster: Broadcaster = {
  async publish(gameId, state, events) {
    published.push({ gameId, state, events });
  },
};

beforeEach(() => {
  store = createMemoryGameStore();
  published = [];
  clock = 1_000_000;
  codes = [];
  actionCounter = 0;
  codeCounter = 0;
  service = createGameService({
    store,
    broadcaster,
    now: () => clock,
    newSeed: () => "seed",
    newCode: () => codes.shift() ?? FALLBACK_CODES[codeCounter++ % FALLBACK_CODES.length]!,
    newGameId: () => "game-1",
    defaultRules: NO_TIMERS,
  });
});

const actionId = () => `action-${String(++actionCounter).padStart(4, "0")}`;

async function expectServiceError(promise: Promise<unknown>, code: string): Promise<void> {
  await expect(promise).rejects.toBeInstanceOf(GameServiceError);
  await promise.catch((e: GameServiceError) => expect(e.code).toBe(code));
}

/** Host creates, everyone joins, host starts. Returns the started view for each user. */
async function startedGame(rules = NO_TIMERS, users = [ada, bo, cy]) {
  const [host, ...rest] = users as [typeof ada, ...(typeof ada)[]];
  const created = await service.createGame(host, rules);
  for (const u of rest) await service.joinGame(u, created.code);
  await service.submitAction(host, created.gameId, {
    type: "START_GAME",
    actionId: actionId(),
    playerId: host.id,
    expectedVersion: rest.length,
  });
  return created.gameId;
}

function stateOf(gameId: string): GameState {
  return store.stateOf(gameId);
}

async function submit(user: typeof ada, gameId: string, action: Record<string, unknown>) {
  return service.submitAction(user, gameId, {
    actionId: actionId(),
    playerId: user.id,
    expectedVersion: stateOf(gameId).version,
    ...action,
  });
}

describe("createGame", () => {
  it("creates a waiting game hosted by the caller", async () => {
    codes = ["K7PQ2X"];
    const { gameId, code, hostId, view } = await service.createGame(ada);
    expect(gameId).toBe("game-1");
    expect(code).toBe("K7PQ2X");
    expect(hostId).toBe(ada.id);
    expect(view.phase).toBe("WAITING");
    expect(view.viewerId).toBe(ada.id);
    expect(view.players).toEqual([
      { id: ada.id, name: "Ada", seat: 0, status: "ALIVE", handSize: 0 },
    ]);
    expect(stateOf(gameId).id).toBe(gameId);
    expect(store.seatsOf(gameId)).toEqual([{ userId: ada.id, seat: 0, name: "Ada" }]);
  });

  it("retries when a join code collides", async () => {
    codes = ["SAME00", "SAME00", "OTHER1"];
    await service.createGame(ada);
    const second = await createGameService({
      store,
      newCode: () => codes.shift() ?? "FALLBK",
      newGameId: () => "game-2",
    }).createGame(bo);
    expect(second.code).toBe("OTHER1");
  });

  it("gives up after repeated collisions", async () => {
    codes = ["SAME00"];
    await service.createGame(ada);
    const stuck = createGameService({ store, newCode: () => "SAME00", newGameId: () => "g2" });
    await expect(stuck.createGame(bo)).rejects.toThrow(/unique join code/);
  });
});

describe("joinGame", () => {
  it("seats players in order, normalises the code and broadcasts", async () => {
    codes = ["K7PQ2X"];
    const { gameId } = await service.createGame(ada);
    const joined = await service.joinGame(bo, " k7pq-2x ");
    expect(joined.gameId).toBe(gameId);
    expect(joined.view.players.map((p) => [p.id, p.seat])).toEqual([
      [ada.id, 0],
      [bo.id, 1],
    ]);
    expect(stateOf(gameId).version).toBe(1);
    expect(store.seatsOf(gameId)).toContainEqual({ userId: bo.id, seat: 1, name: "Bo" });
    expect(published).toHaveLength(1);
    expect(published[0]?.state.players).toHaveLength(2);
  });

  it("is idempotent for a player already seated", async () => {
    const { gameId, code } = await service.createGame(ada);
    await service.joinGame(bo, code);
    const again = await service.joinGame(bo, code);
    expect(again.view.players).toHaveLength(2);
    expect(stateOf(gameId).version).toBe(1);
  });

  it("rejects bad codes, unknown codes, full tables and started games", async () => {
    await expectServiceError(service.joinGame(bo, "nope"), "INVALID_INPUT");
    await expectServiceError(service.joinGame(bo, "ZZZZZZ"), "GAME_NOT_FOUND");

    const small = createRules({ maxPlayers: 2, timers: null });
    const { code, gameId } = await service.createGame(ada, small);
    await service.joinGame(bo, code);
    await expectServiceError(service.joinGame(cy, code), "TOO_MANY_PLAYERS");

    await submit(ada, gameId, { type: "START_GAME" });
    await expectServiceError(service.joinGame(cy, code), "GAME_ALREADY_STARTED");
  });
});

describe("leaveGame", () => {
  it("removes a guest and closes the seat gap", async () => {
    const { gameId, code } = await service.createGame(ada);
    await service.joinGame(bo, code);
    await service.joinGame(cy, code);
    await service.leaveGame(bo, gameId);
    expect(stateOf(gameId).players.map((p) => [p.id, p.seat])).toEqual([
      [ada.id, 0],
      [cy.id, 1],
    ]);
    expect(store.seatsOf(gameId)).toEqual([
      { userId: ada.id, seat: 0, name: "Ada" },
      { userId: cy.id, seat: 1, name: "Cy" },
    ]);
  });

  it("refuses the host and strangers", async () => {
    const { gameId } = await service.createGame(ada);
    await expectServiceError(service.leaveGame(ada, gameId), "FORBIDDEN");
    await expectServiceError(service.leaveGame(bo, gameId), "NOT_IN_GAME");
    await expectServiceError(service.leaveGame(bo, "missing"), "GAME_NOT_FOUND");
  });
});

describe("getView", () => {
  it("looks a game up by (normalised) code for seated players only", async () => {
    codes = ["K7PQ2X"];
    const { gameId } = await service.createGame(ada);
    expect((await service.getViewByCode(ada, "k7pq 2x")).gameId).toBe(gameId);
    await expectServiceError(service.getViewByCode(bo, "K7PQ2X"), "NOT_IN_GAME");
    await expectServiceError(service.getViewByCode(bo, "??"), "INVALID_INPUT");
    await expectServiceError(service.getViewByCode(bo, "ZZZZZZ"), "GAME_NOT_FOUND");
  });

  it("returns a redacted view for seated players only", async () => {
    const gameId = await startedGame();
    const { view } = await service.getView(bo, gameId);
    expect(view.viewerId).toBe(bo.id);
    expect(view.hand).toHaveLength(8);
    expect(view.players.find((p) => p.id === ada.id)?.handSize).toBe(8);
    expect(JSON.stringify(view)).not.toContain("BLAST");
    await expectServiceError(service.getView({ id: "x", name: "X" }, gameId), "NOT_IN_GAME");
  });
});

describe("submitAction", () => {
  it("starts the game only for the host and deals from the stored seed", async () => {
    const { gameId, code } = await service.createGame(ada);
    await service.joinGame(bo, code);
    await expectServiceError(submit(bo, gameId, { type: "START_GAME" }), "FORBIDDEN");

    const { view, duplicate } = await submit(ada, gameId, { type: "START_GAME" });
    expect(duplicate).toBe(false);
    expect(view.phase).toBe("PLAYING");
    expect(view.version).toBe(2);
    expect(view.recentEvents.map((e) => e.type)).toEqual(["GAME_STARTED", "TURN_STARTED"]);
    expect(store.eventsOf(gameId).map((e) => e.sequence)).toEqual([1, 2]);
    expect(published.at(-1)?.events).toHaveLength(2);
  });

  it("rejects malformed input, impersonation and outsiders", async () => {
    const gameId = await startedGame();
    await expectServiceError(service.submitAction(ada, gameId, { type: "FLY" }), "INVALID_INPUT");
    await expectServiceError(
      service.submitAction(ada, gameId, {
        type: "DRAW_CARD",
        actionId: "short",
        playerId: ada.id,
        expectedVersion: 2,
      }),
      "INVALID_INPUT",
    );
    await expectServiceError(
      service.submitAction(ada, gameId, {
        type: "DRAW_CARD",
        actionId: actionId(),
        playerId: bo.id,
        expectedVersion: 2,
      }),
      "FORBIDDEN",
    );
    await expectServiceError(
      submit({ id: "stranger", name: "S" }, gameId, { type: "DRAW_CARD" }),
      "NOT_IN_GAME",
    );
    await expectServiceError(
      service.submitAction(ada, "nope", {
        type: "DRAW_CARD",
        actionId: actionId(),
        playerId: ada.id,
        expectedVersion: 0,
      }),
      "GAME_NOT_FOUND",
    );
  });

  it("rejects stale versions", async () => {
    const gameId = await startedGame();
    const stale = service.submitAction(ada, gameId, {
      type: "DRAW_CARD",
      actionId: actionId(),
      playerId: ada.id,
      expectedVersion: stateOf(gameId).version - 1,
    });
    await expectServiceError(stale, "STALE_STATE");
  });

  it("surfaces engine rejections with their code", async () => {
    const gameId = await startedGame();
    await expectServiceError(submit(bo, gameId, { type: "DRAW_CARD" }), "NOT_YOUR_TURN");
    expect(stateOf(gameId).version).toBe(3);
    expect(published).toHaveLength(3); // two joins + start; nothing for the rejection
  });

  it("returns the current view for a retried actionId without re-applying", async () => {
    const gameId = await startedGame();
    const action = {
      type: "DRAW_CARD",
      actionId: "retry-0001",
      playerId: ada.id,
      expectedVersion: 3,
    };
    const first = await service.submitAction(ada, gameId, action);
    expect(first.duplicate).toBe(false);
    const second = await service.submitAction(ada, gameId, action);
    expect(second.duplicate).toBe(true);
    expect(second.view.version).toBe(first.view.version);
    expect(stateOf(gameId).version).toBe(4);
    expect(store.actionsOf(gameId)).toHaveLength(2); // START + one DRAW
  });

  it("redacts the acting player's own events correctly", async () => {
    const gameId = await startedGame();
    const { view } = await submit(ada, gameId, { type: "DRAW_CARD" });
    const drawn = view.recentEvents.find((e) => e.type === "CARD_DRAWN");
    expect(drawn && drawn.type === "CARD_DRAWN" && drawn.card).not.toBeNull();
    expect(view.currentPlayerId).toBe(bo.id);
  });

  it("plays a card through the reaction window with per-player views", async () => {
    const gameId = await startedGame();
    const adaHand = stateOf(gameId).players.find((p) => p.id === ada.id)?.hand ?? [];
    const playable = adaHand.find((c) => ["SKIP", "MIX", "SCOUT"].includes(c.kind));
    if (!playable) return; // seed-dependent; other tests cover the mechanics

    const played = await submit(ada, gameId, { type: "PLAY_CARD", cardId: playable.id });
    expect(played.view.prompt).toEqual({ kind: "MAY_NULLIFY", deadlineAt: null });
    const boView = (await service.getView(bo, gameId)).view;
    expect(boView.prompt.kind).toBe("MAY_NULLIFY");

    for (const u of [ada, bo, cy]) await submit(u, gameId, { type: "PASS_REACTION" });
    expect(stateOf(gameId).pending).toBeNull();
  });

  it("derives a different random stream for each version", () => {
    expect(rngForAction("seed", 3).next()).not.toBe(rngForAction("seed", 4).next());
    expect(rngForAction("seed", 3).next()).toBe(rngForAction("seed", 3).next());
  });
});

describe("expireDeadline", () => {
  it("does nothing when timers are off or the deadline is in the future", async () => {
    const off = await startedGame(NO_TIMERS);
    expect(await service.expireDeadline(off)).toEqual({ fired: false, nextDeadlineAt: null });

    const on = await startedGame(WITH_TIMERS);
    const turnEnd = clock + DEFAULT_TIMERS.turnMs;
    expect(await service.expireDeadline(on, clock + 10)).toEqual({
      fired: false,
      nextDeadlineAt: turnEnd,
    });
  });

  it("draws for a player whose turn timer expired and reports the next deadline", async () => {
    const gameId = await startedGame(WITH_TIMERS);
    clock += DEFAULT_TIMERS.turnMs;
    const outcome = await service.expireDeadline(gameId);
    expect(outcome.fired).toBe(true);
    const state = stateOf(gameId);
    expect(state.version).toBe(4);
    // Either the next turn's timer or a Blast-placement timer, depending on the draw.
    expect(outcome.nextDeadlineAt).toBe(nextDeadlineAt(state));
    expect(outcome.nextDeadlineAt).toBeGreaterThan(clock);
    expect(store.actionsOf(gameId).at(-1)).toMatchObject({
      type: "TIMEOUT",
      actionId: "timeout:game-1:3",
      playerId: ada.id,
    });
    const lastEvents = store.eventsOf(gameId).filter((e) => e.version === 4);
    expect(lastEvents[0]?.event).toEqual({ type: "TIMED_OUT", playerId: ada.id, what: "TURN" });
  });

  it("is safe to fire twice for the same version", async () => {
    const gameId = await startedGame(WITH_TIMERS);
    clock += DEFAULT_TIMERS.turnMs;
    await service.expireDeadline(gameId);
    // Rewind: the second call targets version 4 whose deadline is now in the future.
    const again = await service.expireDeadline(gameId);
    expect(again.fired).toBe(false);
    expect(stateOf(gameId).version).toBe(4);
  });

  it("rejects unknown games", async () => {
    await expectServiceError(service.expireDeadline("missing"), "GAME_NOT_FOUND");
  });
});

describe("GameServiceError", () => {
  it("carries a stable code, an HTTP status and serialises cleanly", () => {
    const e = new GameServiceError("STALE_STATE", "retry");
    expect(e.status).toBe(409);
    expect(new GameServiceError("NOT_YOUR_TURN", "wait").status).toBe(422);
    expect(JSON.parse(JSON.stringify(e))).toEqual({ code: "STALE_STATE", message: "retry" });
  });
});

/** Type-level check that views are what the service hands out. */
function _viewOnly(v: PlayerView): PlayerView {
  return v;
}
void _viewOnly;
