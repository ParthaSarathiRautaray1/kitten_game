/** Reasons the engine can reject an action. Stable strings — safe to show/i18n on the client. */
export const GAME_ERROR_CODES = [
  "GAME_NOT_STARTED",
  "GAME_ALREADY_STARTED",
  "GAME_FINISHED",
  "NOT_ENOUGH_PLAYERS",
  "TOO_MANY_PLAYERS",
  "ALREADY_IN_GAME",
  "UNKNOWN_PLAYER",
  "PLAYER_ELIMINATED",
  "NOT_YOUR_TURN",
  "CARD_NOT_IN_HAND",
  "CARD_NOT_PLAYABLE",
  "INVALID_TARGET",
  "TARGET_REQUIRED",
  "NOT_A_PAIR",
  "NO_REACTION_PENDING",
  "ALREADY_PASSED",
  "ACTION_NOT_ALLOWED_NOW",
  "INVALID_POSITION",
  "STALE_STATE",
  "DUPLICATE_ACTION",
] as const;

export type GameErrorCode = (typeof GAME_ERROR_CODES)[number];

export interface GameError {
  readonly code: GameErrorCode;
  readonly message: string;
}
