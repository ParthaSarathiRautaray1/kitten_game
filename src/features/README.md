# features

Feature-scoped UI + Server Functions, e.g. `lobby/`, `game-board/`, `history/`.
A feature may compose `components/` and call `server/*`, but the rules of the
game live in `src/game/` and authorisation lives in `server/games`.

| Feature       | Contents                                                                |
| ------------- | ----------------------------------------------------------------------- |
| `lobby/`      | Create/join form, waiting room, start/leave Server Functions (module 8) |
| `game-board/` | `GameRoom` (live SSE wrapper, module 9) and the game board (module 10)  |

## `game-board/`

| File               | Purpose                                                                     |
| ------------------ | --------------------------------------------------------------------------- |
| `game-room.tsx`    | Subscribes via `useGameView`; swaps waiting room ↔ board as the phase moves |
| `game-board.tsx`   | The table: headline, seats, deck/discard, prompt panel, hand, table talk    |
| `prompt-panel.tsx` | Renders exactly what `view.prompt` asks (turn, Nullify, trade, placement)   |
| `hand.tsx`         | The viewer's cards; which are tappable depends on the prompt (`HandMode`)   |
| `player-strip.tsx` | Seats in turn order with hand sizes, current player, eliminations, winner   |
| `board-model.ts`   | Pure, tested helpers: selection rules, targets, labels, event narration     |
| `use-event-log.ts` | Folds `view.recentEvents` into a short log + the viewer's live Scout peek   |

The board never decides legality itself: it only offers moves the prompt
allows, and the server/engine still validate every action.
