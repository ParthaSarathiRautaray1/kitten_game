import { z } from "zod";
import { DISPLAY_NAME_MAX } from "@/types/user";

/** Form-field validation for the lobby. Shared by the Server Functions and tests. */

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name")
  .max(DISPLAY_NAME_MAX, `Names are at most ${DISPLAY_NAME_MAX} characters`);

export const lobbyIntentSchema = z.enum(["create", "join"]);

export const lobbyFormSchema = z.discriminatedUnion("intent", [
  z.object({ intent: z.literal("create"), name: displayNameSchema }),
  z.object({
    intent: z.literal("join"),
    name: displayNameSchema,
    code: z.string().trim().min(1, "Enter the join code"),
  }),
]);

export type LobbyForm = z.infer<typeof lobbyFormSchema>;

export interface LobbyFormState {
  readonly error: string | null;
  /** Echoed so the form can keep what the user typed after a failed submit. */
  readonly values: { readonly name: string; readonly code: string };
}

export const EMPTY_LOBBY_FORM: LobbyFormState = { error: null, values: { name: "", code: "" } };

export function formValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/** Validate the lobby form; returns the parsed input or a message for the user. */
export function parseLobbyForm(
  formData: FormData,
): { ok: true; data: LobbyForm } | { ok: false; state: LobbyFormState } {
  const values = { name: formValue(formData, "name"), code: formValue(formData, "code") };
  const intent = lobbyIntentSchema.safeParse(formValue(formData, "intent"));
  if (!intent.success) return { ok: false, state: { error: "Choose create or join", values } };

  const result = lobbyFormSchema.safeParse({ intent: intent.data, ...values });
  if (!result.success) {
    return { ok: false, state: { error: result.error.issues[0]?.message ?? "Invalid", values } };
  }
  return { ok: true, data: result.data };
}
