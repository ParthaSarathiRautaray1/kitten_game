# server/realtime

Pushes game updates to browsers and fires timers.

```
GameService.commit ──► Broadcaster.publish(gameId, state, events)
                          ├── scheduler.arm(gameId, nextDeadlineAt(state))
                          └── bus.publish(gameId, { state, events })
                                  └── every open /events stream → toPlayerView(state, viewer) → SSE
```

| File             | Contents                                                                        |
| ---------------- | ------------------------------------------------------------------------------- |
| `bus.ts`         | `GameBus` interface + `createLocalBus()` (in-process Map of listeners)          |
| `scheduler.ts`   | `createDeadlineScheduler` — one timer per game, calls `service.expireDeadline`  |
| `broadcaster.ts` | The production `Broadcaster`: bus + scheduler                                   |
| `sse.ts`         | `createViewStream` — SSE of the caller's `PlayerView`; heartbeat; poll fallback |

Wiring lives in `server/games/instance.ts` (`getRuntime()`); the route is
`GET /api/games/:id/events`; the client side is `hooks/use-game-view.ts`.

## Deployment notes

- **Single process** (`next dev`, one container): everything is instant via the
  local bus and in-process timers.
- **Multiple instances / serverless**: the bus only reaches clients on the same
  instance, so streams also poll the database every 5 s and sweep overdue
  deadlines on each tick. Games stay correct, just up to 5 s slower. Replace
  `createLocalBus` with a Redis/Postgres-backed `GameBus` to get instant fan-out
  everywhere; nothing else changes.
- Firing a timeout early or twice is safe — the engine re-checks every deadline.
