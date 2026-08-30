import { describe, expect, it } from "vitest";
import { parseLobbyForm } from "./schemas";

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

describe("parseLobbyForm", () => {
  it("accepts a create request with just a name", () => {
    const result = parseLobbyForm(form({ intent: "create", name: "  Ada " }));
    expect(result).toEqual({ ok: true, data: { intent: "create", name: "Ada" } });
  });

  it("accepts a join request with a name and code", () => {
    const result = parseLobbyForm(form({ intent: "join", name: "Bo", code: " k7pq2x" }));
    expect(result).toEqual({ ok: true, data: { intent: "join", name: "Bo", code: "k7pq2x" } });
  });

  it("requires a name and echoes the typed values", () => {
    const result = parseLobbyForm(form({ intent: "create", name: "  ", code: "ABC" }));
    expect(result).toEqual({
      ok: false,
      state: { error: "Enter a name", values: { name: "  ", code: "ABC" } },
    });
  });

  it("requires a code to join", () => {
    const result = parseLobbyForm(form({ intent: "join", name: "Bo" }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.state.error).toMatch(/join code/);
  });

  it("caps the name length", () => {
    const result = parseLobbyForm(form({ intent: "create", name: "x".repeat(33) }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.state.error).toMatch(/32/);
  });

  it("rejects an unknown intent", () => {
    const result = parseLobbyForm(form({ intent: "hack", name: "Ada" }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.state.error).toMatch(/create or join/);
  });
});
