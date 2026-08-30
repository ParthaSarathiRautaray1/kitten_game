import { GAME_ERROR_CODES, type GameErrorCode } from "@/game/types";

/** Failures the service adds on top of the engine's own `GameErrorCode`s. */
export const SERVICE_ERROR_CODES = [
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_IN_GAME",
  "GAME_NOT_FOUND",
  "INVALID_INPUT",
] as const;

export type GameServiceErrorCode = GameErrorCode | (typeof SERVICE_ERROR_CODES)[number];

const HTTP_STATUS: Partial<Record<GameServiceErrorCode, number>> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_IN_GAME: 403,
  GAME_NOT_FOUND: 404,
  INVALID_INPUT: 400,
  STALE_STATE: 409,
  DUPLICATE_ACTION: 409,
};

/**
 * The one error type the service throws. `code` is stable and safe to show
 * to clients; `status` is a suggested HTTP status for route handlers.
 */
export class GameServiceError extends Error {
  override readonly name = "GameServiceError";
  readonly code: GameServiceErrorCode;
  readonly status: number;

  constructor(code: GameServiceErrorCode, message: string) {
    super(message);
    this.code = code;
    this.status = HTTP_STATUS[code] ?? 422;
  }

  /** Plain object for serialising across the network. */
  toJSON(): { code: GameServiceErrorCode; message: string } {
    return { code: this.code, message: this.message };
  }
}

export function isGameServiceError(error: unknown): error is GameServiceError {
  return error instanceof GameServiceError;
}

export function isEngineErrorCode(code: string): code is GameErrorCode {
  return (GAME_ERROR_CODES as readonly string[]).includes(code);
}
