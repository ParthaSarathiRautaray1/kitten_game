import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { GameRoom } from "@/features/game-board/game-room";
import { DEFAULT_RULES } from "@/game/rules";
import { clientEnv } from "@/lib/env";
import { getSessionUser } from "@/server/auth/session";
import { isValidJoinCode, normalizeJoinCode } from "@/server/games/codes";
import { GameServiceError } from "@/server/games/errors";
import { getGameService } from "@/server/games/instance";
import { type GameSummary } from "@/server/games/service";

interface GamePageProps {
  readonly params: Promise<{ code: string }>;
}

export async function generateMetadata({ params }: GamePageProps): Promise<Metadata> {
  const { code } = await params;
  return { title: `Game ${normalizeJoinCode(code)}` };
}

/**
 * /game/:code — the table. Visitors without a session are sent home with
 * the code pre-filled; seated players get the live room (waiting room or
 * board, switched client-side as the phase changes).
 */
export default async function GamePage({ params }: GamePageProps) {
  const { code: rawCode } = await params;
  const code = normalizeJoinCode(rawCode);
  if (!isValidJoinCode(code)) notFound();

  const user = await getSessionUser();
  if (!user) redirect(`/?code=${code}`);

  const games = getGameService();
  let summary: GameSummary;
  try {
    summary = await games.getViewByCode(user, code);
  } catch (error) {
    if (error instanceof GameServiceError && error.code === "NOT_IN_GAME") {
      // Invite link: seat them if the game is still open, otherwise explain.
      try {
        summary = await games.joinGame(user, code);
      } catch (joinError) {
        if (joinError instanceof GameServiceError) {
          return <Blocked code={code} message={joinError.message} />;
        }
        throw joinError;
      }
    } else if (error instanceof GameServiceError && error.code === "GAME_NOT_FOUND") {
      notFound();
    } else {
      throw error;
    }
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-10 sm:px-8">
      <GameRoom
        gameId={summary.gameId}
        code={code}
        hostId={summary.hostId}
        initialView={summary.view}
        minPlayers={DEFAULT_RULES.minPlayers}
        maxPlayers={DEFAULT_RULES.maxPlayers}
        inviteUrl={`${clientEnv.NEXT_PUBLIC_APP_URL}/game/${code}`}
      />
    </main>
  );
}

function Blocked({ code, message }: { code: string; message: string }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-10 text-center">
      <h1 className="text-2xl font-bold">Can’t join {code}</h1>
      <p className="text-muted max-w-sm">{message}</p>
      <Link href="/" className="btn text-accent underline">
        Back to the lobby
      </Link>
    </main>
  );
}
