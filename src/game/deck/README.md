# game/deck

Deck construction and manipulation. Pure and deterministic — every random
choice goes through an injected `Rng`.

| File         | Contents                                                          |
| ------------ | ----------------------------------------------------------------- |
| `rng.ts`     | `Rng` interface, `createRng(seed)` (mulberry32), `createSeed()`   |
| `shuffle.ts` | Immutable Fisher–Yates `shuffle(items, rng)`                      |
| `deck.ts`    | `draw`, `peek`, `insertAt`, `insertRandomly`, position validation |
| `setup.ts`   | `dealInitialSetup(rules, playerCount, rng)` — hands + seeded deck |

Index 0 of a deck array is the **top**. Functions never mutate their inputs.

The seed is generated on the server (`createSeed`), stored with the game and
never sent to players; the whole game can be replayed from it.
