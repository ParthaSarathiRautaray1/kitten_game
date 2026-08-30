# Blast Deck — Database Design

PostgreSQL via Prisma 7. Schema: [`prisma/schema.prisma`](../prisma/schema.prisma).
Migrations: [`prisma/migrations/`](../prisma/migrations/).

## Tables

```
users ──< game_players >── games ──< game_events
  └──────────(host)──────────┘  └──< applied_actions
```

| Table             | Purpose                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------- |
| `users`           | Anyone who can sit at a table. Guests for now; credentials come with the auth module.       |
| `games`           | One row per game. `state` JSON is the authoritative `GameState`; other columns are indexes. |
| `game_players`    | Seat assignment (`seat`, snapshot `name`, final `placement`). Unique per user and per seat. |
| `game_events`     | Append-only engine event log, `sequence` contiguous per game. Drives history and replay.    |
| `applied_actions` | `(gameId, actionId)` of every accepted action → makes client retries idempotent.            |

## Why JSON state + relational columns?

The engine works on an immutable `GameState` value. Persisting it as one JSON
document means a commit is a single row update — no partial writes, no
drift between a dozen tables. The columns beside it (`status`, `version`,
`winnerId`, timestamps) exist so lobbies and history can be queried without
parsing JSON, and so the optimistic lock has a plain integer to compare.

**Rule:** the JSON is the truth; columns are derived on every write.

## Concurrency model

```
UPDATE games SET state = $1, version = $2, ...
WHERE id = $3 AND version = $expected     -- optimistic lock
```

- `updateMany` returns `count = 0` → `StaleStateError`; the client re-syncs.
- `applied_actions` primary key violation → `DuplicateActionError`; the
  server replies with the cached result rather than re-applying.
- Both happen inside one transaction with the event inserts, so a failure
  rolls everything back (`gameRepository.commitAction`).

## Reading state safely

`gameRepository.findById/findByCode` run the JSON through `parseGameState()`
(Zod). A corrupted or hand-edited row fails loudly instead of feeding the
engine garbage.

## Local development

Options, from simplest to most production-like:

1. **Prisma local Postgres** — `npx prisma dev` prints a `DATABASE_URL`; paste
   it into `.env`.
2. **Docker** — `docker run -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:16`.
3. **Neon / Supabase** — paste the pooled connection string.

Then:

```bash
npm run db:migrate          # apply migrations (creates the DB if needed)
npm run db:studio           # browse data
```

## Integration tests

`npm run test:db` runs `src/server/db/*.test.ts` against `TEST_DATABASE_URL`
from `.env.test`. Tables are **truncated** between tests — use a dedicated
database. Without the variable the suite is skipped, so `npm test` stays
database-free.
