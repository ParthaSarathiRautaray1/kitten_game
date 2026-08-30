# game/types

Domain types shared across engine, server and UI. **Types, constants and Zod validators — no game logic.**

| File         | Contents                                               |
| ------------ | ------------------------------------------------------ |
| `card.ts`    | `CardKind`, `CreatureSpecies`, `Card`                  |
| `player.ts`  | `Player` (server) and `PublicPlayer` (redacted)        |
| `state.ts`   | `GameState` (server-only truth), `Pending` sub-states  |
| `action.ts`  | `GameAction` — intents sent by clients / server timers |
| `event.ts`   | `GameEvent` — facts emitted by the engine              |
| `error.ts`   | `GameErrorCode` — stable rejection reasons             |
| `view.ts`    | `PlayerView` — the only shape sent to browsers         |
| `schemas.ts` | Zod validators for the above (DB / network boundaries) |

See [docs/ARCHITECTURE.md](../../../docs/ARCHITECTURE.md) for how these fit together.
