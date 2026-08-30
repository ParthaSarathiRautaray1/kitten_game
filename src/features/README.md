# features

Feature-scoped UI + Server Functions, e.g. `lobby/`, `game-board/`, `history/`.
A feature may compose `components/` and call `server/*`, but the rules of the
game live in `src/game/` and authorisation lives in `server/games`.

| Feature       | Contents                                                                   |
| ------------- | -------------------------------------------------------------------------- |
| `lobby/`      | Create/join form, waiting room, start/leave Server Functions (module 8)    |
| `game-board/` | `GameRoom` (live SSE wrapper, module 9) and the game board (modules 10-12) |

## `game-board/`

| File                | Purpose                                                                      |
| ------------------- | ---------------------------------------------------------------------------- |
| `game-room.tsx`     | Subscribes via `useGameView`; swaps waiting room ↔ board as the phase moves  |
| `game-board.tsx`    | The table: headline, seats, deck/discard, prompt panel, hand, table talk     |
| `prompt-panel.tsx`  | Renders exactly what `view.prompt` asks (turn, Nullify, trade, placement)    |
| `hand.tsx`          | The viewer's cards; which are tappable depends on the prompt (`HandMode`)    |
| `player-strip.tsx`  | Seats in turn order with hand sizes, current player, eliminations, winner    |
| `game-over.tsx`     | Results screen: winner, final standings, the way back to the lobby           |
| `rules-sheet.tsx`   | Card reference for the whole deck, built from the card definitions           |
| `history-sheet.tsx` | The full table-talk log, newest first                                        |
| `board-model.ts`    | Pure, tested helpers: selection rules, targets, labels, standings, narration |
| `log-model.ts`      | Pure log reducer: entries, Scout peek, play under reaction, eliminations     |
| `presence.ts`       | Pure: connection banner, when the board locks, screen-reader announcements   |
| `use-event-log.ts`  | React wrapper that folds `view.recentEvents` through `log-model`             |

The board never decides legality itself: it only offers moves the prompt
allows, and the server/engine still validate every action. It also locks
itself while the SSE stream is down, since the version it holds may be stale.
