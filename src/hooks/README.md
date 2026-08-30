# hooks

Client-side React hooks.

| Hook            | Purpose                                                                      |
| --------------- | ---------------------------------------------------------------------------- |
| `useGameView`   | Keeps a `PlayerView` live over `GET /api/games/:id/events` (SSE)             |
| `useGameAction` | Posts actions with a fresh `actionId` + `expectedVersion`; applies the reply |
| `useNow`        | Ticking clock (`null` during SSR/hydration) for countdowns                   |
