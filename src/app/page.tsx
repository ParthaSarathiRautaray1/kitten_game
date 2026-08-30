import { LobbyForm } from "@/features/lobby/lobby-form";
import { getSessionUser } from "@/server/auth/session";
import { normalizeJoinCode } from "@/server/games/codes";

interface HomePageProps {
  readonly searchParams: Promise<{ code?: string | string[] }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const { code } = await searchParams;
  const initialCode = normalizeJoinCode(Array.isArray(code) ? (code[0] ?? "") : (code ?? ""));
  const user = await getSessionUser();

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-10 text-center sm:px-8">
      <p className="text-accent text-xs font-semibold tracking-[0.3em] uppercase">
        {initialCode ? "You've been invited" : "Play with friends"}
      </p>
      <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">Blast Deck</h1>
      <p className="text-muted max-w-md text-base sm:text-lg">
        A real-time multiplayer card game of chaos, shields and blasts. Draw carefully — one of
        those cards goes off.
      </p>
      <LobbyForm initialCode={initialCode} initialName={user?.name ?? ""} />
    </main>
  );
}
