"use client";

import { useActionState } from "react";
import { Button } from "@/components/button";
import { TextInput } from "@/components/text-input";
import { lobbyAction } from "./actions";
import { EMPTY_LOBBY_FORM, type LobbyFormState } from "./schemas";

export interface LobbyFormProps {
  /** Pre-filled join code, e.g. from an invite link. */
  readonly initialCode?: string;
  readonly initialName?: string;
}

/**
 * One form, two intents: the buttons carry `name="intent"` so a single
 * Server Function decides whether to create or join. Works without JS too.
 */
export function LobbyForm({ initialCode = "", initialName = "" }: LobbyFormProps) {
  const initial: LobbyFormState = {
    ...EMPTY_LOBBY_FORM,
    values: { name: initialName, code: initialCode },
  };
  const [state, formAction, pending] = useActionState(lobbyAction, initial);

  return (
    <form action={formAction} className="flex w-full max-w-xs flex-col gap-4">
      <TextInput
        id="name"
        name="name"
        label="Your name"
        autoComplete="nickname"
        maxLength={32}
        required
        defaultValue={state.values.name}
      />
      <TextInput
        id="code"
        name="code"
        label="Join code"
        placeholder="e.g. K7PQ2X"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        maxLength={8}
        className="font-mono tracking-[0.3em] uppercase"
        defaultValue={state.values.code}
      />

      {state.error && (
        <p role="alert" className="text-danger text-sm">
          {state.error}
        </p>
      )}

      <div className="mt-2 flex flex-col gap-3">
        <Button type="submit" name="intent" value="join" variant="secondary" disabled={pending}>
          Join game
        </Button>
        <Button type="submit" name="intent" value="create" disabled={pending}>
          Create game
        </Button>
      </div>
      <p className="text-muted text-xs">
        {pending ? "One moment…" : "Leave the code empty to start a new table."}
      </p>
    </form>
  );
}
