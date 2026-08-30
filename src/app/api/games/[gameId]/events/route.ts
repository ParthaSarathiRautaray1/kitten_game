import { getSessionUser } from "@/server/auth/session";
import { getRuntime } from "@/server/games/instance";
import { serviceErrorResponse, unauthenticatedResponse } from "@/server/http";
import { createViewStream, SSE_HEADERS } from "@/server/realtime/sse";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ gameId: string }> };

/**
 * GET /api/games/:gameId/events — Server-Sent Events.
 * `event: view` messages carry `{ view: PlayerView }`; the first arrives
 * immediately, later ones whenever the game changes.
 */
export async function GET(request: Request, { params }: Context): Promise<Response> {
  const user = await getSessionUser();
  if (!user) return unauthenticatedResponse();

  const { gameId } = await params;
  const { service, bus, scheduler } = getRuntime();

  // Fail fast with a normal JSON error if the caller may not watch this game.
  try {
    await service.getView(user, gameId);
  } catch (error) {
    return serviceErrorResponse(error);
  }

  const stream = createViewStream({
    gameId,
    user,
    bus,
    loadView: () => service.getView(user, gameId),
    sweep: () => scheduler.sweep(gameId),
    signal: request.signal,
  });
  return new Response(stream, { headers: SSE_HEADERS });
}
