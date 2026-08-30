# server/games

The server-authority pipeline (docs/ARCHITECTURE.md §2), independent of HTTP
and of Prisma.

```ts
import { createGameService } from "@/server/games";
import { prismaGameStore } from "@/server/games/prisma-store";

const games = createGameService({ store: prismaGameStore });

await games.createGame(user); // → { gameId, code, view }
await games.joinGame(user, "k7pq-2x"); // normalises the code
await games.submitAction(user, gameId, body); // untrusted JSON in, PlayerView out
await games.expireDeadline(gameId); // scheduler: fire TIMEOUT if due
```

| File              | Contents                                                                        |
| ----------------- | ------------------------------------------------------------------------------- |
| `service.ts`      | `createGameService(deps)` — create/join/leave, `submitAction`, `expireDeadline` |
| `store.ts`        | `GameStore` and `Broadcaster` interfaces the service depends on                 |
| `prisma-store.ts` | `GameStore` over `gameRepository`                                               |
| `schemas.ts`      | Zod schema for the client action envelope (`+ expectedVersion`)                 |
| `errors.ts`       | `GameServiceError` — engine codes plus `FORBIDDEN`, `NOT_IN_GAME`, …            |
| `codes.ts`        | Join code generation / normalisation                                            |
| `rng.ts`          | `rngForAction(seed, version)` — one random stream per applied action            |
| `deadlines.ts`    | `nextDeadlineAt`, `waitingOn` — what the timer scheduler needs                  |

## `submitAction` step by step

1. Validate the JSON envelope (`INVALID_INPUT`).
2. `action.playerId` must equal the session user (`FORBIDDEN`); the user must be
   seated (`NOT_IN_GAME`); only the host may `START_GAME`.
3. If `actionId` was already applied → return the current view with
   `duplicate: true` (safe retries).
4. `expectedVersion` must equal the stored version (`STALE_STATE`).
5. `engine.apply` with `rngForAction(seed, version)` and the injected clock.
6. `store.commitAction` — one transaction, optimistic lock. A lost race maps to
   `STALE_STATE`; a lost idempotency race is reported as a duplicate.
7. `broadcaster.publish(gameId, state, events)` for realtime fan-out (module 9).
8. Return `toPlayerView(state, user, events)`.

Every dependency (store, clock, seed, code generator, broadcaster) is injected,
and `service.test.ts` runs the whole flow on `src/test/memory-game-store.ts`.
