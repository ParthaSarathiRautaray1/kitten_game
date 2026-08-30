/**
 * Integration tests against a real PostgreSQL database.
 *
 * Skipped unless TEST_DATABASE_URL is set (see `npm run test:db`). The
 * database is truncated between tests — never point this at real data.
 */
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_RULES } from "@/game/rules";
import { type GameState } from "@/game/types";
import { PrismaClient } from "@/generated/prisma/client";
import { DuplicateActionError, GameNotFoundError, StaleStateError } from "./errors";
import { gameRepository } from "./game-repository";

const url = process.env["TEST_DATABASE_URL"];

describe.skipIf(!url)("gameRepository (integration)", () => {
  let db: PrismaClient;
  let hostId: string;

  const baseState = (overrides: Partial<GameState> = {}): GameState => ({
    id: "pending",
    phase: "WAITING",
    rules: DEFAULT_RULES,
    version: 0,
    players: [{ id: hostId, name: "Host", seat: 0, status: "ALIVE", hand: [] }],
    currentPlayerId: null,
    turnDirection: 1,
    turnsRemaining: 0,
    deck: [],
    discard: [],
    pending: null,
    turnDeadlineAt: null,
    winnerId: null,
    ...overrides,
  });

  beforeAll(async () => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
    await db.$connect();
  });

  afterAll(async () => {
    await db.$disconnect();
  });

  beforeEach(async () => {
    await db.$executeRawUnsafe(
      'TRUNCATE "applied_actions", "game_events", "game_players", "games", "users" CASCADE',
    );
    const host = await db.user.create({ data: { displayName: "Host" } });
    hostId = host.id;
  });

  async function createGame(code = "ABC123") {
    return gameRepository.create(
      { code, hostId, hostName: "Host", rules: DEFAULT_RULES, state: baseState(), seed: "seed" },
      db,
    );
  }

  it("creates a game with the host seated at 0 and round-trips the state", async () => {
    const created = await createGame();
    const loaded = await gameRepository.findById(created.id, db);
    expect(loaded.version).toBe(0);
    expect(loaded.state.phase).toBe("WAITING");
    expect(loaded.state.players[0]?.id).toBe(hostId);

    const seats = await db.gamePlayer.findMany({ where: { gameId: created.id } });
    expect(seats).toHaveLength(1);
    expect(seats[0]?.seat).toBe(0);
  });

  it("finds a game by join code and throws for unknown codes", async () => {
    const created = await createGame("JOINME");
    expect((await gameRepository.findByCode("JOINME", db)).id).toBe(created.id);
    await expect(gameRepository.findByCode("NOPE", db)).rejects.toBeInstanceOf(GameNotFoundError);
  });

  it("rejects duplicate join codes", async () => {
    await createGame("SAME01");
    await expect(createGame("SAME01")).rejects.toThrow();
  });

  it("commits an action: bumps version, appends events, records the action", async () => {
    const game = await createGame();
    const next = baseState({ version: 1, phase: "PLAYING", currentPlayerId: hostId });

    await gameRepository.commitAction(
      {
        gameId: game.id,
        expectedVersion: 0,
        action: { type: "START_GAME", actionId: "a1", playerId: hostId },
        nextState: next,
        events: [
          { type: "GAME_STARTED", firstPlayerId: hostId },
          { type: "TURN_STARTED", playerId: hostId, turnsRemaining: 1 },
        ],
      },
      db,
    );

    const loaded = await gameRepository.findById(game.id, db);
    expect(loaded.version).toBe(1);
    expect(loaded.state.phase).toBe("PLAYING");

    const row = await db.game.findUniqueOrThrow({ where: { id: game.id } });
    expect(row.status).toBe("PLAYING");
    expect(row.startedAt).not.toBeNull();

    const events = await gameRepository.listEvents(game.id, 0, db);
    expect(events.map((e) => e.sequence)).toEqual([1, 2]);
    expect(events[0]?.event.type).toBe("GAME_STARTED");

    expect(await gameRepository.findAppliedAction(game.id, "a1", db)).toBe(1);
    expect(await gameRepository.findAppliedAction(game.id, "missing", db)).toBeNull();
  });

  it("continues event sequence numbers across commits", async () => {
    const game = await createGame();
    const commit = (version: number, actionId: string) =>
      gameRepository.commitAction(
        {
          gameId: game.id,
          expectedVersion: version - 1,
          action: { type: "DRAW_CARD", actionId, playerId: hostId },
          nextState: baseState({ version }),
          events: [{ type: "TURN_STARTED", playerId: hostId, turnsRemaining: 1 }],
        },
        db,
      );
    await commit(1, "a1");
    await commit(2, "a2");
    const events = await gameRepository.listEvents(game.id, 0, db);
    expect(events.map((e) => [e.sequence, e.version])).toEqual([
      [1, 1],
      [2, 2],
    ]);
    expect(await gameRepository.listEvents(game.id, 1, db)).toHaveLength(1);
  });

  it("rejects a stale write and leaves the game untouched", async () => {
    const game = await createGame();
    await expect(
      gameRepository.commitAction(
        {
          gameId: game.id,
          expectedVersion: 5,
          action: { type: "DRAW_CARD", actionId: "a1", playerId: hostId },
          nextState: baseState({ version: 6 }),
          events: [{ type: "TURN_STARTED", playerId: hostId, turnsRemaining: 1 }],
        },
        db,
      ),
    ).rejects.toBeInstanceOf(StaleStateError);

    expect((await gameRepository.findById(game.id, db)).version).toBe(0);
    expect(await db.gameEvent.count({ where: { gameId: game.id } })).toBe(0);
  });

  it("rejects a duplicate actionId and rolls back the whole transaction", async () => {
    const game = await createGame();
    const input = (version: number) => ({
      gameId: game.id,
      expectedVersion: version - 1,
      action: { type: "DRAW_CARD" as const, actionId: "same", playerId: hostId },
      nextState: baseState({ version }),
      events: [{ type: "TURN_STARTED" as const, playerId: hostId, turnsRemaining: 1 }],
    });
    await gameRepository.commitAction(input(1), db);
    await expect(gameRepository.commitAction(input(2), db)).rejects.toBeInstanceOf(
      DuplicateActionError,
    );

    // The version bump inside the failed transaction must have been rolled back.
    expect((await gameRepository.findById(game.id, db)).version).toBe(1);
    expect(await db.gameEvent.count({ where: { gameId: game.id } })).toBe(1);
  });

  it("only lets one of two concurrent writers win", async () => {
    const game = await createGame();
    const attempt = (actionId: string) =>
      gameRepository.commitAction(
        {
          gameId: game.id,
          expectedVersion: 0,
          action: { type: "DRAW_CARD", actionId, playerId: hostId },
          nextState: baseState({ version: 1 }),
          events: [],
        },
        db,
      );
    const results = await Promise.allSettled([attempt("x"), attempt("y")]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(StaleStateError);
    expect((await gameRepository.findById(game.id, db)).version).toBe(1);
  });

  it("refuses to load corrupted state JSON", async () => {
    const game = await createGame();
    await db.game.update({ where: { id: game.id }, data: { state: { nonsense: true } } });
    await expect(gameRepository.findById(game.id, db)).rejects.toThrow();
  });
});
