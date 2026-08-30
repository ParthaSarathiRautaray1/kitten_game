# Blast Deck

A real-time multiplayer card game of chaos, shields and blasts. Draw carefully — one of those
cards goes off.

> Original game — original terminology, rules and artwork. Not affiliated with any commercial
> card game.

## Tech stack

| Layer      | Choice                                    |
| ---------- | ----------------------------------------- |
| Frontend   | Next.js (App Router), React, Tailwind CSS |
| Language   | TypeScript (strict)                       |
| Database   | PostgreSQL via Prisma                     |
| Validation | Zod                                       |
| Tests      | Vitest (unit), Playwright (e2e)           |
| Deploy     | Vercel + managed Postgres (Neon/Supabase) |

## Getting started

```bash
cp .env.example .env      # a local Postgres URL is already filled in
npm install               # also runs `prisma generate`
npm run db:up             # start PostgreSQL in Docker (waits until healthy)
npm run db:migrate        # create the schema
npm run dev               # http://localhost:3000
```

No Docker? Point `DATABASE_URL` at any PostgreSQL 15+ instance (Neon, Supabase,
`npx prisma dev`) and skip `db:up`. See [docs/DATABASE.md](./docs/DATABASE.md).

## Scripts

| Script                    | Purpose                                     |
| ------------------------- | ------------------------------------------- |
| `npm run dev`             | Start the dev server                        |
| `npm run build`           | Production build                            |
| `npm run typecheck`       | `tsc --noEmit`                              |
| `npm run lint`            | ESLint                                      |
| `npm run format`          | Prettier (write) / `format:check` to verify |
| `npm test`                | Vitest unit tests                           |
| `npm run test:e2e`        | Playwright end-to-end tests                 |
| `npm run test:e2e:db`     | ...including the flows that need a database |
| `npm run check`           | typecheck + lint + format:check + test      |
| `npm run db:up`           | Start local PostgreSQL (Docker Compose)     |
| `npm run db:down`         | Stop it; the data volume survives           |
| `npm run db:reset`        | Drop the volume and start clean             |
| `npm run db:migrate`      | `prisma migrate dev`                        |
| `npm run db:generate`     | `prisma generate`                           |
| `npm run db:studio`       | Prisma Studio                               |
| `npm run test:db`         | Integration tests against a real database   |
| `npm run db:migrate:test` | Migrate the integration-test database       |

## Documentation

- [Rulebook](./docs/GAME_RULES.md) — cards, turns, Nullify, elimination, timers
- [Architecture](./docs/ARCHITECTURE.md) — layers, server authority, engine contract, concurrency

## Architecture

```
src/
  app/          Next.js routes (App Router)
  components/   Presentational React components
  features/     Feature-scoped UI (lobby, game board, ...)
  game/         Pure game logic — no React, no Prisma
    engine/     Authoritative state machine
    cards/      Card definitions
    deck/       Deck building & seeded shuffling
    rules/      Tunable rule configuration
    types/      Game domain types
  server/       Server-only code (db, auth, realtime)
    db/         Prisma client & data access
  lib/          Shared infrastructure (env, logging)
  hooks/        Client React hooks
  types/        Cross-cutting types
  utils/        Small pure helpers
e2e/            Playwright tests
prisma/         Schema & migrations
```

Each folder has a `README.md` describing its responsibility.

### Server authority

The server is the single source of truth. The browser only sends intents ("draw a card");
the server authenticates, validates turn order, runs the game engine, persists the result and
broadcasts the new state. The client never decides the outcome of a random operation.

## Environment variables

See [`.env.example`](./.env.example).

| Variable              | Required | Description                        |
| --------------------- | -------- | ---------------------------------- |
| `DATABASE_URL`        | yes      | PostgreSQL connection string       |
| `SESSION_SECRET`      | prod     | Signs session cookies (≥ 32 chars) |
| `NEXT_PUBLIC_APP_URL` | no       | Public origin (default localhost)  |
