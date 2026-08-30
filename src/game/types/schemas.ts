import { z } from "zod";
import { CREATURE_SPECIES, NON_CREATURE_KINDS } from "./card";
import { type GameState } from "./state";
import { type RuleConfig } from "../rules/config";

/**
 * Zod schemas mirroring the domain types.
 *
 * Used wherever data crosses a trust boundary — JSON loaded from the
 * database, payloads arriving from clients. `satisfies` keeps them in sync
 * with the TypeScript types at compile time.
 */

export const cardSchema = z.discriminatedUnion("kind", [
  z.object({
    id: z.string().min(1),
    kind: z.literal("CREATURE"),
    species: z.enum(CREATURE_SPECIES),
  }),
  z.object({
    id: z.string().min(1),
    kind: z.enum(NON_CREATURE_KINDS),
  }),
]);

export const playerSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  seat: z.number().int().min(0),
  status: z.enum(["ALIVE", "ELIMINATED"]),
  hand: z.array(cardSchema),
});

export const timerConfigSchema = z.object({
  turnMs: z.number().int().positive(),
  reactionMs: z.number().int().positive(),
  tradeResponseMs: z.number().int().positive(),
  blastPlacementMs: z.number().int().positive(),
});

export const ruleConfigSchema = z.object({
  minPlayers: z.number().int().min(2),
  maxPlayers: z.number().int().min(2),
  initialHandSize: z.number().int().min(0),
  initialShieldsPerPlayer: z.number().int().min(0),
  totalShields: z.number().int().min(0),
  minSpareShields: z.number().int().min(0),
  blastOffset: z.number().int().min(0),
  scoutDepth: z.number().int().min(1),
  strikeTurns: z.number().int().min(1),
  deckCounts: z.object({
    SKIP: z.number().int().min(0),
    STRIKE: z.number().int().min(0),
    REBOUND: z.number().int().min(0),
    MIX: z.number().int().min(0),
    SCOUT: z.number().int().min(0),
    TRADE: z.number().int().min(0),
    NULLIFY: z.number().int().min(0),
  }),
  creaturesPerSpecies: z.number().int().min(0),
  creatureSpecies: z.array(z.enum(CREATURE_SPECIES)),
  timers: timerConfigSchema.nullable(),
});

const deadline = z.number().nullable();

export const pendingSchema = z
  .discriminatedUnion("kind", [
    z.object({
      kind: z.literal("REACTION"),
      play: z.object({
        playerId: z.string().min(1),
        cardIds: z.array(z.string().min(1)),
        targetPlayerId: z.string().nullable(),
      }),
      nullifyCount: z.number().int().min(0),
      passedBy: z.array(z.string()),
      deadlineAt: deadline,
    }),
    z.object({
      kind: z.literal("TRADE_RESPONSE"),
      fromPlayerId: z.string().min(1),
      toPlayerId: z.string().min(1),
      deadlineAt: deadline,
    }),
    z.object({
      kind: z.literal("BLAST_PLACEMENT"),
      playerId: z.string().min(1),
      blastCardId: z.string().min(1),
      deadlineAt: deadline,
    }),
  ])
  .nullable();

export const gameStateSchema = z.object({
  id: z.string().min(1),
  phase: z.enum(["WAITING", "PLAYING", "FINISHED"]),
  rules: ruleConfigSchema,
  version: z.number().int().min(0),
  players: z.array(playerSchema),
  currentPlayerId: z.string().nullable(),
  turnDirection: z.union([z.literal(1), z.literal(-1)]),
  turnsRemaining: z.number().int().min(0),
  deck: z.array(cardSchema),
  discard: z.array(cardSchema),
  pending: pendingSchema,
  turnDeadlineAt: deadline,
  winnerId: z.string().nullable(),
});

/** Compile-time check that the schemas produce the domain types. */
type _RuleCheck = z.infer<typeof ruleConfigSchema> extends RuleConfig ? true : never;
type _StateCheck = z.infer<typeof gameStateSchema> extends GameState ? true : never;
const _ruleCheck: _RuleCheck = true;
const _stateCheck: _StateCheck = true;
void _ruleCheck;
void _stateCheck;

export function parseGameState(input: unknown): GameState {
  return gameStateSchema.parse(input);
}

export function parseRuleConfig(input: unknown): RuleConfig {
  return ruleConfigSchema.parse(input);
}
