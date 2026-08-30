# game/rules

Rule configuration as **data**. Change balance here, not in the engine.

- `config.ts` — `RuleConfig`, `DEFAULT_RULES`, `createRules(overrides)`
- `composition.ts` — derives per-game card counts from rules + player count, and
  `validateRules()` to reject impossible configurations.

Full rulebook: [docs/GAME_RULES.md](../../../docs/GAME_RULES.md).
