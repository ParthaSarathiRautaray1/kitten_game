# game/cards

The card registry. Original names, text and behaviour flags — no copyrighted content.

| File             | Contents                                                                    |
| ---------------- | --------------------------------------------------------------------------- |
| `definitions.ts` | `CARD_DEFINITIONS` / `CREATURE_DEFINITIONS`: display metadata + behaviour   |
| `factory.ts`     | `createStandardCard(s)`, `createCreatureCard(s)`, id scheme, `parseCardId`  |
| `predicates.ts`  | `isMatchingPair`, `endsTurn`, `requiresTarget`, `findCard`, `removeCards` … |

The engine asks the registry how a card behaves (`endsTurn`, `nullifiable`, …)
rather than hard-coding kinds, so adding a card is: add the kind to
`types/card.ts`, add a definition here, add its count to `rules/config.ts`.

Card ids: `SKIP-3`, `CREATURE-EMBER_FOX-1` — unique per game, allocated by the
deck builder.
