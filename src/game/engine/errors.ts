import { type GameError, type GameErrorCode } from "../types";
import { type ApplyFailure } from "./types";

/**
 * Thrown inside handlers to abort a transition. `apply` converts it into an
 * `ApplyFailure`; any other exception is a bug and is allowed to propagate.
 */
export class EngineRejection extends Error {
  readonly code: GameErrorCode;

  constructor(code: GameErrorCode, message: string) {
    super(message);
    this.name = "EngineRejection";
    this.code = code;
  }

  toGameError(): GameError {
    return { code: this.code, message: this.message };
  }
}

export function reject(code: GameErrorCode, message: string): never {
  throw new EngineRejection(code, message);
}

export function failure(code: GameErrorCode, message: string): ApplyFailure {
  return { ok: false, error: { code, message } };
}
