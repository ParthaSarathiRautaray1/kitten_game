"use server";

import { redirect } from "next/navigation";
import { ensureSessionUser, getSessionUser } from "@/server/auth/session";
import { getGameService } from "@/server/games/instance";
import { describeServiceError } from "@/server/http";
import { type LobbyFormState, parseLobbyForm } from "./schemas";

/**
 * Lobby Server Functions. Expected failures come back as state for
 * `useActionState`; success redirects. (`redirect` throws, so it is always
 * called outside the try/catch.)
 */

export async function lobbyAction(
  _previous: LobbyFormState,
  formData: FormData,
): Promise<LobbyFormState> {
  const parsed = parseLobbyForm(formData);
  if (!parsed.ok) return parsed.state;
  const { data } = parsed;

  let code: string;
  try {
    const user = await ensureSessionUser(data.name);
    const games = getGameService();
    const summary =
      data.intent === "create"
        ? await games.createGame(user)
        : await games.joinGame(user, data.code);
    code = summary.code;
  } catch (error) {
    return {
      error: describeServiceError(error),
      values: { name: data.name, code: data.intent === "join" ? data.code : "" },
    };
  }
  redirect(`/game/${code}`);
}

export interface RoomActionState {
  readonly error: string | null;
}

/** Host presses "Start game". Needs the lobby version the button was rendered with. */
export async function startGameAction(
  _previous: RoomActionState,
  formData: FormData,
): Promise<RoomActionState> {
  const gameId = String(formData.get("gameId") ?? "");
  const version = Number(formData.get("version"));
  const user = await getSessionUser();
  if (!user) return { error: "Your session expired — go back and join again" };

  try {
    await getGameService().submitAction(user, gameId, {
      type: "START_GAME",
      actionId: crypto.randomUUID(),
      playerId: user.id,
      expectedVersion: version,
    });
    return { error: null };
  } catch (error) {
    return { error: describeServiceError(error) };
  }
}

/** A guest leaves the waiting room and returns home. */
export async function leaveGameAction(formData: FormData): Promise<void> {
  const gameId = String(formData.get("gameId") ?? "");
  const user = await getSessionUser();
  if (user) {
    try {
      await getGameService().leaveGame(user, gameId);
    } catch {
      // Already gone, game started, or host — either way, home is the right place.
    }
  }
  redirect("/");
}
