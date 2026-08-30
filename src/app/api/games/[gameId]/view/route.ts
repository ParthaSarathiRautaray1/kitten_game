import { getSessionUser } from "@/server/auth/session";
import { getGameService } from "@/server/games/instance";
import { serviceErrorResponse, unauthenticatedResponse } from "@/server/http";

type Context = { params: Promise<{ gameId: string }> };

/** GET /api/games/:gameId/view → the caller's redacted `PlayerView` plus code/host. */
export async function GET(_request: Request, { params }: Context): Promise<Response> {
  const user = await getSessionUser();
  if (!user) return unauthenticatedResponse();

  const { gameId } = await params;
  try {
    const summary = await getGameService().getView(user, gameId);
    return Response.json(summary, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return serviceErrorResponse(error);
  }
}
