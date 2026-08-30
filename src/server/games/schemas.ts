import { z } from "zod";
import { type GameAction, type PlayerId } from "@/game/types";

/**
 * The action envelope a client submits. Everything here is untrusted; the
 * service re-checks `playerId` against the session and `expectedVersion`
 * against the stored game before the engine sees it.
 */

const cardId = z.string().min(1).max(64);
const playerId = z.string().min(1).max(64);

const envelope = {
  /** Client-generated id (UUID recommended) used for retry de-duplication. */
  actionId: z.string().min(8).max(64),
  playerId,
  /** `state.version` the client based this action on. */
  expectedVersion: z.number().int().min(0),
};

export const submittedActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("START_GAME"), ...envelope }),
  z.object({ type: z.literal("DRAW_CARD"), ...envelope }),
  z.object({
    type: z.literal("PLAY_CARD"),
    ...envelope,
    cardId,
    targetPlayerId: playerId.optional(),
  }),
  z.object({
    type: z.literal("PLAY_PAIR"),
    ...envelope,
    cardIds: z.tuple([cardId, cardId]),
    targetPlayerId: playerId,
  }),
  z.object({ type: z.literal("PLAY_NULLIFY"), ...envelope, cardId }),
  z.object({ type: z.literal("PASS_REACTION"), ...envelope }),
  z.object({ type: z.literal("GIVE_CARD"), ...envelope, cardId }),
  z.object({ type: z.literal("PLACE_BLAST"), ...envelope, position: z.number().int().min(0) }),
]);

export type SubmittedAction = z.infer<typeof submittedActionSchema>;

/** Split a validated envelope into the engine action and the version it targets. */
export function toGameAction(input: SubmittedAction): {
  action: GameAction;
  expectedVersion: number;
} {
  const { expectedVersion, ...rest } = input;
  if (rest.type === "PLAY_CARD") {
    const { targetPlayerId, ...base } = rest;
    const action: GameAction =
      targetPlayerId === undefined ? base : { ...base, targetPlayerId: targetPlayerId as PlayerId };
    return { action, expectedVersion };
  }
  return { action: rest, expectedVersion };
}
