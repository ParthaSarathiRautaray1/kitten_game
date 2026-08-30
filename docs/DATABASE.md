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

[`docker-compose.yml`](../docker-compose.yml) runs PostgreSQL 17 with the two
databases this repo expects — `blast_deck` for the app and `blast_deck_test`
for the integration suite (created once by
[`docker/postgres/init-test-db.sql`](../docker/postgres/init-test-db.sql)).

```bash
npm run db:up               # start it, waiting until the healthcheck passes
npm run db:migrate          # apply migrations to blast_deck
npm run db:migrate:test     # apply them to blast_deck_test
npm run db:studio           # browse data
npm run db:down             # stop (data survives in a named volume)
npm run db:reset            # drop the volume and start clean
```

The default `.env` already points at it:
`postgresql://postgres:postgres@localhost:5432/blast_deck?schema=public`.

Without Docker, any PostgreSQL 15+ instance works — `npx prisma dev`, Neon or
Supabase — just put its connection string in `DATABASE_URL`.

## Integration tests

`npm run test:db` runs `src/server/db/*.test.ts` against `TEST_DATABASE_URL`
from `.env.test`. Tables are **truncated** between tests — use a dedicated
database. Without the variable the suite is skipped, so `npm test` stays
database-free.

The Playwright specs that need a database (`e2e/lobby.spec.ts`,
`e2e/board.spec.ts`) skip themselves unless `E2E_DB=1` is set; run them with
`npm run test:e2e:db` once `npm run db:up && npm run db:migrate` has been done.

`.env.test` is git-ignored; create it with both variables pointing at the test
database (`DATABASE_URL` is what `prisma migrate deploy` reads):

```
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/blast_deck_test?schema=public"
TEST_DATABASE_URL="postgresql://postgres:postgres@localhost:5432/blast_deck_test?schema=public"
```
