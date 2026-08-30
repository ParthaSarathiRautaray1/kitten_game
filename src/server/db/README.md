# server/db

Persistence layer. Server-only — every module here imports `server-only`.

| File                 | Responsibility                                                 |
| -------------------- | -------------------------------------------------------------- |
| `client.ts`          | Prisma client singleton (node-postgres driver adapter)         |
| `game-repository.ts` | Load/save games, optimistic-locked `commitAction`, event log   |
| `errors.ts`          | `StaleStateError`, `DuplicateActionError`, `GameNotFoundError` |

State loaded from the `games.state` JSON column is validated with
`parseGameState()` (`src/game/types/schemas.ts`) before use — the database is a
trust boundary too.

Integration tests: `npm run test:db` (needs `TEST_DATABASE_URL` in `.env.test`).
See [docs/DATABASE.md](../../../docs/DATABASE.md).
