import { GameServiceError, isGameServiceError } from "./games/errors";

/**
 * Helpers for Route Handlers: a uniform JSON error envelope
 * `{ error: { code, message } }` with the status suggested by the error.
 */

export interface ErrorBody {
  readonly error: { readonly code: string; readonly message: string };
}

export function errorResponse(code: string, message: string, status: number): Response {
  const body: ErrorBody = { error: { code, message } };
  return Response.json(body, { status });
}

export function unauthenticatedResponse(): Response {
  return errorResponse("UNAUTHENTICATED", "Sign in (or create a guest) first", 401);
}

/** Map a thrown `GameServiceError` to a response; rethrow anything else. */
export function serviceErrorResponse(error: unknown): Response {
  if (isGameServiceError(error)) {
    return errorResponse(error.code, error.message, error.status);
  }
  throw error;
}

/** Parse a JSON body, returning a 400 response instead of throwing on garbage. */
export async function readJson(request: Request): Promise<unknown | Response> {
  try {
    return (await request.json()) as unknown;
  } catch {
    return errorResponse("INVALID_INPUT", "Request body must be JSON", 400);
  }
}

/** Human-readable message for a service failure, for forms. */
export function describeServiceError(error: unknown): string {
  if (error instanceof GameServiceError) return error.message;
  return "Something went wrong, please try again";
}
