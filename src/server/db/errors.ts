/** Thrown when a write was attempted against an outdated game version. */
export class StaleStateError extends Error {
  override readonly name = "StaleStateError";

  constructor(
    readonly gameId: string,
    readonly expectedVersion: number,
  ) {
    super(`Game ${gameId} is not at version ${expectedVersion}`);
  }
}

/** Thrown when an actionId was already applied to the game. */
export class DuplicateActionError extends Error {
  override readonly name = "DuplicateActionError";

  constructor(
    readonly gameId: string,
    readonly actionId: string,
  ) {
    super(`Action ${actionId} was already applied to game ${gameId}`);
  }
}

/** Thrown when a game cannot be found by id or code. */
export class GameNotFoundError extends Error {
  override readonly name = "GameNotFoundError";

  constructor(readonly lookup: string) {
    super(`Game not found: ${lookup}`);
  }
}

/** Thrown when a freshly generated join code collides with an existing game. */
export class DuplicateJoinCodeError extends Error {
  override readonly name = "DuplicateJoinCodeError";

  constructor(readonly code: string) {
    super(`Join code ${code} is already in use`);
  }
}
