import { getSessionUser } from "@/server/auth/session";
import { getGameService } from "@/server/games/instance";
import { readJson, serviceErrorResponse, unauthenticatedResponse } from "@/server/http";

type Context = { params: Promise<{ gameId: string }> };

/**
 * POST /api/games/:gameId/actions — submit one game action.
 *
 * Body: the client action envelope `{ type, actionId, playerId, expectedVersion, … }`.
 * Responds with `{ view, duplicate }`; `duplicate: true` means the actionId had
 * already been applied and `view` is simply the current state.
 */
export async function POST(request: Request, { params }: Context): Promise<Response> {
  const user = await getSessionUser();
  if (!user) return unauthenticatedResponse();

  const body = await readJson(request);
  if (body instanceof Response) return body;

  const { gameId } = await params;
  try {
    const outcome = await getGameService().submitAction(user, gameId, body);
    return Response.json(outcome, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return serviceErrorResponse(error);
  }
}
