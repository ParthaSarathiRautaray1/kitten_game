import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGame } from "@/game/engine";
import { createRules } from "@/game/rules";
import { type GameEvent, type GameState, type PlayerView } from "@/game/types";
import { type DeadlineOutcome, type GameSummary } from "../games/service";
import { createRealtimeBroadcaster } from "./broadcaster";
import { createLocalBus } from "./bus";
import { createDeadlineScheduler } from "./scheduler";
import { createViewStream, formatSse } from "./sse";

const rules = createRules({ timers: null });
const ada = { id: "ada", name: "Ada" };

function state(version: number, players = [ada]): GameState {
  const base = createGame({ id: "g1", rules, host: ada });
  return {
    ...base,
    version,
    players: players.map((p, seat) => ({ ...p, seat, status: "ALIVE", hand: [] })),
  };
}

describe("local bus", () => {
  it("delivers to subscribers of the same game only and supports unsubscribe", () => {
    const bus = createLocalBus();
    const got: number[] = [];
    const off = bus.subscribe("g1", (u) => got.push(u.state.version));
    bus.subscribe("g2", () => got.push(-1));
    bus.publish("g1", { state: state(1), events: [] });
    expect(got).toEqual([1]);
    expect(bus.listenerCount("g1")).toBe(1);
    off();
    bus.publish("g1", { state: state(2), events: [] });
    expect(got).toEqual([1]);
    expect(bus.listenerCount("g1")).toBe(0);
  });

  it("keeps delivering when one listener throws", () => {
    const bus = createLocalBus();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const got: number[] = [];
    bus.subscribe("g1", () => {
      throw new Error("boom");
    });
    bus.subscribe("g1", (u) => got.push(u.state.version));
    bus.publish("g1", { state: state(3), events: [] });
    expect(got).toEqual([3]);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("deadline scheduler", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function outcome(fired: boolean, next: number | null): DeadlineOutcome {
    return { fired, nextDeadlineAt: next };
  }

  it("fires at the deadline and re-arms from the outcome", async () => {
    const now = 1_000_000;
    vi.setSystemTime(now);
    const expire = vi.fn<(id: string) => Promise<DeadlineOutcome>>();
    expire
      .mockResolvedValueOnce(outcome(true, now + 2_000))
      .mockResolvedValueOnce(outcome(true, null));
    const scheduler = createDeadlineScheduler({ expire });

    scheduler.arm("g1", now + 1_000);
    expect(scheduler.armed("g1")).toBe(now + 1_000);
    await vi.advanceTimersByTimeAsync(999);
    expect(expire).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(expire).toHaveBeenCalledTimes(1);
    expect(scheduler.armed("g1")).toBe(now + 2_000);

    await vi.advanceTimersByTimeAsync(2_000);
    expect(expire).toHaveBeenCalledTimes(2);
    expect(scheduler.armed("g1")).toBeNull();
  });

  it("replaces the timer when re-armed, cancels on null, and caps long sleeps", async () => {
    const now = 1_000_000;
    vi.setSystemTime(now);
    const expire = vi.fn(async () => outcome(false, null));
    const scheduler = createDeadlineScheduler({ expire, maxDelayMs: 500 });

    scheduler.arm("g1", now + 10_000);
    await vi.advanceTimersByTimeAsync(500); // capped: fires a harmless early sweep
    expect(expire).toHaveBeenCalledTimes(1);

    scheduler.arm("g1", now + 700);
    scheduler.arm("g1", now + 700); // same deadline → no-op
    scheduler.arm("g1", null);
    expect(scheduler.armed("g1")).toBeNull();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(expire).toHaveBeenCalledTimes(1);
  });

  it("coalesces concurrent sweeps and survives a failing expire", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    let resolve: (o: DeadlineOutcome) => void = () => {};
    const expire = vi
      .fn<(id: string) => Promise<DeadlineOutcome>>()
      .mockImplementationOnce(() => new Promise((r) => (resolve = r)))
      .mockRejectedValueOnce(new Error("db down"));
    const scheduler = createDeadlineScheduler({ expire });

    const a = scheduler.sweep("g1");
    const b = scheduler.sweep("g1");
    expect(a).toBe(b);
    resolve(outcome(true, null));
    expect(await a).toEqual(outcome(true, null));

    expect(await scheduler.sweep("g1")).toEqual(outcome(false, null));
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("realtime broadcaster", () => {
  it("publishes to the bus and arms the scheduler from the state", async () => {
    const bus = createLocalBus();
    const armed: (number | null)[] = [];
    const scheduler = createDeadlineScheduler({
      expire: async () => ({ fired: false, nextDeadlineAt: null }),
    });
    const armSpy = vi.spyOn(scheduler, "arm").mockImplementation((_, at) => {
      armed.push(at);
    });
    const broadcaster = createRealtimeBroadcaster(bus, scheduler);
    const received: GameEvent[][] = [];
    bus.subscribe("g1", (u) => received.push([...u.events]));

    const timed: GameState = {
      ...state(5),
      phase: "PLAYING",
      rules: createRules(),
      currentPlayerId: ada.id,
      turnsRemaining: 1,
      turnDeadlineAt: 123_456,
    };
    await broadcaster.publish("g1", timed, [
      { type: "TURN_STARTED", playerId: ada.id, turnsRemaining: 1 },
    ]);
    expect(armed).toEqual([123_456]);
    expect(received).toEqual([[{ type: "TURN_STARTED", playerId: ada.id, turnsRemaining: 1 }]]);
    armSpy.mockRestore();
  });
});

describe("view stream", () => {
  const decoder = new TextDecoder();

  function summaryFor(s: GameState): GameSummary {
    return {
      gameId: "g1",
      code: "ABCDEF",
      hostId: ada.id,
      view: viewOf(s),
    };
  }

  function viewOf(s: GameState): PlayerView {
    return {
      gameId: s.id,
      viewerId: ada.id,
      phase: s.phase,
      version: s.version,
      players: s.players.map((p) => ({
        id: p.id,
        name: p.name,
        seat: p.seat,
        status: p.status,
        handSize: 0,
      })),
      hand: [],
      currentPlayerId: null,
      turnDirection: 1,
      turnsRemaining: 0,
      deckSize: 0,
      discardTop: null,
      prompt: { kind: "NONE" },
      turnDeadlineAt: null,
      winnerId: null,
      recentEvents: [],
    };
  }

  async function readChunks(stream: ReadableStream<Uint8Array>, count: number): Promise<string[]> {
    const reader = stream.getReader();
    const chunks: string[] = [];
    while (chunks.length < count) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(decoder.decode(value));
    }
    reader.releaseLock();
    return chunks;
  }

  it("sends the current view first, then bus updates, then closes on abort", async () => {
    const bus = createLocalBus();
    const controller = new AbortController();
    const stream = createViewStream({
      gameId: "g1",
      user: ada,
      bus,
      loadView: async () => summaryFor(state(1)),
      signal: controller.signal,
      heartbeatMs: 60_000,
      pollMs: 60_000,
    });

    const [first] = await readChunks(stream, 1);
    expect(first).toContain("event: view");
    expect(JSON.parse(first!.split("data: ")[1]!).view.version).toBe(1);
    expect(bus.listenerCount("g1")).toBe(1);

    bus.publish("g1", { state: state(2), events: [] });
    bus.publish("g1", { state: state(2), events: [] }); // duplicate version ignored
    const reader = stream.getReader();
    const second = decoder.decode((await reader.read()).value);
    expect(JSON.parse(second.split("data: ")[1]!).view.version).toBe(2);

    controller.abort();
    expect((await reader.read()).done).toBe(true);
    expect(bus.listenerCount("g1")).toBe(0);
  });

  it("polls as a fallback, sweeping deadlines first", async () => {
    vi.useFakeTimers();
    try {
      const bus = createLocalBus();
      const controller = new AbortController();
      const calls: string[] = [];
      let version = 1;
      const stream = createViewStream({
        gameId: "g1",
        user: ada,
        bus,
        loadView: async () => {
          calls.push("load");
          return summaryFor(state(version));
        },
        sweep: async () => {
          calls.push("sweep");
        },
        signal: controller.signal,
        heartbeatMs: 60_000,
        pollMs: 1_000,
      });
      const reader = stream.getReader();
      await reader.read(); // initial view
      version = 2;
      await vi.advanceTimersByTimeAsync(1_000);
      const chunk = decoder.decode((await reader.read()).value);
      expect(calls).toEqual(["load", "sweep", "load"]);
      expect(JSON.parse(chunk.split("data: ")[1]!).view.version).toBe(2);
      controller.abort();
    } finally {
      vi.useRealTimers();
    }
  });

  it("reports a load failure and closes", async () => {
    const stream = createViewStream({
      gameId: "g1",
      user: ada,
      bus: createLocalBus(),
      loadView: async () => {
        throw new Error("nope");
      },
      signal: new AbortController().signal,
    });
    const reader = stream.getReader();
    const chunk = decoder.decode((await reader.read()).value);
    expect(chunk).toBe(formatSse("error", { message: "nope" }));
    expect((await reader.read()).done).toBe(true);
  });
});
