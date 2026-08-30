# game/engine

The authoritative state machine. Pure functions only — randomness and time are
injected through an `EngineContext`, so every result is reproducible.

```ts
import { apply, createGame, addPlayer, toPlayerView } from "@/game/engine";

const result = apply(state, action, { rng: createRng(seed), now: Date.now() });
if (result.ok) {
  persist(result.state, result.events);
  broadcast(toPlayerView(result.state, viewerId, result.events));
} else {
  respond(result.error); // { code: GameErrorCode, message }
}
```

| File         | Contents                                                                      |
| ------------ | ----------------------------------------------------------------------------- |
| `apply.ts`   | `apply(state, action, ctx)` — validates the action, dispatches to a handler   |
| `effects.ts` | State transitions: stage/resolve plays, draw, Blast, elimination, transfers   |
| `turn.ts`    | `startTurn` / `endTurn` — owed turns, next living seat, turn timer            |
| `lobby.ts`   | `createGame`, `addPlayer`, `removePlayer` — the WAITING phase                 |
| `view.ts`    | `toPlayerView`, `promptFor`, `redactEvent` — the only shapes sent to browsers |
| `helpers.ts` | Player lookup, immutable updates, `nextAlivePlayerId`, deadlines              |
| `errors.ts`  | `reject(code, message)` — thrown inside handlers, returned as `GameError`     |
| `types.ts`   | `EngineContext`, `ApplyResult`                                                |

## Guarantees

- **Deterministic**: same `(state, action, ctx)` → same result.
- **Immutable**: the input state is never touched; tests deep-freeze it.
- **Validation first**: phase, turn, ownership, target and pending obligations are
  checked before anything changes. Failures return `{ ok: false, error }`; only
  programming errors throw.
- **Events explain everything**: each success carries an ordered `GameEvent[]`.
  `state.version` increments by exactly one per success.

## How a play resolves

```
PLAY_CARD / PLAY_PAIR
  → cards move hand → discard, pending = REACTION        (CARD_PLAYED, REACTION_OPENED)
  → PLAY_NULLIFY bumps nullifyCount, clears passes        (NULLIFY_PLAYED, REACTION_OPENED)
  → last PASS_REACTION or TIMEOUT closes the window
      odd  nullifyCount → PLAY_CANCELLED, turn continues
      even nullifyCount → PLAY_RESOLVED, then the effect (TURN_SKIPPED, STRIKE_LANDED, …)
```

Strike hands the next player `strikeTurns`, plus everything the striker still owed
if they were under a Strike themselves (2 → 4 → 6). Owed turns of an eliminated
player are dropped.

## Timeouts

`TIMEOUT` is a server-only action. The engine re-checks the relevant deadline
(`pending.deadlineAt` or `turnDeadlineAt`) against `action.now`, so an early or
replayed timeout is rejected. When `rules.timers` is `null`, timeouts are always
rejected and a reaction window closes only when every living player passes.

## RNG discipline (for the server, module 7+)

The engine consumes whatever `ctx.rng` it is given. Rebuilding the generator from
the bare game seed on every request would replay the same random sequence each
time; derive a per-action generator instead, e.g. `createRng(`${seed}:${state.version}`)`.
