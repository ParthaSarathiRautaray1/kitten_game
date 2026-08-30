# Blast Deck — Architecture

## 1. Layers

```
┌──────────────────────────────────────────────────────────────┐
│ Browser (Next.js client)                                     │
│   features/*  components/*  hooks/*                          │
│   Renders a PlayerView. Sends GameAction intents. Never      │
│   computes game outcomes.                                    │
└───────────────▲───────────────────────────────┬──────────────┘
                │ realtime state (PlayerView)   │ actions (HTTPS / WS)
┌───────────────┴───────────────────────────────▼──────────────┐
│ Server (Next.js route handlers / server actions + realtime)  │
│   server/*   lib/*                                           │
│   Auth → load game → authorise → engine.apply → persist →    │
│   broadcast redacted views.                                  │
└───────────────▲───────────────────────────────┬──────────────┘
                │                               │
┌───────────────┴──────────────┐   ┌────────────▼──────────────┐
│ Game engine (pure TS)        │   │ PostgreSQL via Prisma      │
│   game/{types,rules,cards,   │   │   games, players, events   │
│         deck,engine}         │   │                            │
│   apply(state, action, ctx)  │   └────────────────────────────┘
│   → { state, events } | error│
└──────────────────────────────┘
```

**Rule:** `src/game/**` imports nothing from React, Next.js or Prisma. It is a library of pure
functions, fully unit-tested, and could run in a worker or a separate realtime server unchanged.

## 2. Server authority

The client only ever expresses **intent**:

```
client  ──►  { type: "DRAW_CARD", actionId, playerId, expectedVersion }
server:      1. authenticate session → playerId
             2. load GameState by gameId
             3. verify player belongs to game and is ALIVE
             4. verify expectedVersion === state.version   (stale client → reject)
             5. verify actionId not already applied         (duplicate → return cached result)
             6. engine.apply(state, action, ctx)            (pure; validates turn, hand, phase)
             7. persist new state + appended events (single transaction)
             8. broadcast redacted PlayerView to each player
             9. respond with result
```

All randomness (shuffles, draws, random steals) happens inside step 6 using a server-owned RNG.
The client never sees the deck order or other players' hands.

## 3. Game engine contract

```ts
apply(state: GameState, action: GameAction, ctx: EngineContext): ApplyResult
// EngineContext = { rng: Rng; now: number }   — server-owned randomness and clock
// ApplyResult   = { ok: true, state, events } | { ok: false, error: GameError }
```

- **Deterministic**: same `(state, action, ctx)` → same result. Tests inject a seeded RNG
  and a fixed `now`; the engine never reads `Math.random` or `Date.now`.
- **Immutable**: returns a new state; never mutates the input.
- **Validation first**: every action is checked against phase, turn, ownership, target and
  pending obligations before anything changes.
- **Events, not diffs**: the engine explains what happened as a list of `GameEvent`s. The UI
  animates from events; game history is a persisted event log.

### 3.1 Phases

```
WAITING ──START_GAME──► PLAYING ──(one player left)──► FINISHED
```

Within `PLAYING`, `state.pending` describes what the game is waiting for:

| `pending.kind`    | Waiting for                               | Allowed actions                 |
| ----------------- | ----------------------------------------- | ------------------------------- |
| `null`            | Current player to act or draw             | PLAY_CARD, PLAY_PAIR, DRAW_CARD |
| `REACTION`        | Anyone to Nullify, or the window to close | PLAY_NULLIFY, PASS_REACTION     |
| `TRADE_RESPONSE`  | Target to choose a card to give           | GIVE_CARD (target only)         |
| `BLAST_PLACEMENT` | Shielded player to re-insert the Blast    | PLACE_BLAST (that player only)  |

Timers are stored as `deadlineAt` (epoch ms) on the pending object. The engine stays pure; a
server scheduler fires a `TIMEOUT` action when a deadline passes.

### 3.2 Visibility

`GameState` is the full, server-only truth. `toPlayerView(state, viewerId)` produces a redacted
`PlayerView` with only the viewer's own hand, hand **counts** for others, deck size and public
events. Events carry private payloads (e.g. the drawn card) that are stripped for other viewers
by `redactEvent(event, viewerId)`.

## 4. Concurrency & idempotency

- `GameState.version` increments on every applied action. Clients send `expectedVersion`;
  a mismatch is rejected with `STALE_STATE` and the client re-syncs.
- Every action carries a client-generated `actionId` (UUID). The server stores applied action
  ids per game; a repeat returns the original result without re-applying. This makes retries
  after network failure safe.
- Persistence is a single transaction: `UPDATE game SET state, version WHERE id AND version = ?`
  (optimistic lock) plus event inserts. Two racing requests cannot both win.

## 5. Rules as data

`RuleConfig` (`src/game/rules/config.ts`) holds every tunable: player limits, hand size, card
counts, timers, Scout depth, Strike turn count. A game snapshot stores the rules it was created
with, so changing defaults never corrupts in-flight games.

## 6. Module roadmap → code

| Module | Lands in                            |
| ------ | ----------------------------------- |
| 3      | `prisma/schema.prisma`, `server/db` |
| 4      | `game/cards`                        |
| 5      | `game/deck`                         |
| 6      | `game/engine`                       |
| 7      | `server/auth`, `server/games`       |
| 8–9    | `app/`, `features/lobby`, realtime  |
| 10–12  | `features/game-board`, `components` |
