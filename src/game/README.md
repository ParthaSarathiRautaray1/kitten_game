# game

Pure, framework-free game logic. **Must not import React, Next.js or Prisma.**

- `types/` — shared game domain types (players, cards, state)
- `cards/` — card definitions and card registry
- `deck/` — deck building, shuffling, drawing (seeded, deterministic for tests)
- `rules/` — rule configuration so the game can be re-balanced easily
- `engine/` — state machine: validates actions and produces new state + events

Everything here is unit-tested with Vitest.

Design references: [docs/GAME_RULES.md](../../docs/GAME_RULES.md), [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md).
