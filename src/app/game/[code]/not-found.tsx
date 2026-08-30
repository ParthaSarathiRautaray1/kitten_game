import Link from "next/link";

export default function GameNotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-10 text-center">
      <h1 className="text-2xl font-bold">No such game</h1>
      <p className="text-muted max-w-sm text-sm">
        That code does not match any table. Codes are six characters, like{" "}
        <span className="font-mono">K7PQ2X</span>.
      </p>
      <Link href="/" className="btn text-accent underline">
        Back to the lobby
      </Link>
    </main>
  );
}
