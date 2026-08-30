import { describe, expect, it } from "vitest";
import { GameServiceError } from "./games/errors";
import {
  describeServiceError,
  readJson,
  serviceErrorResponse,
  unauthenticatedResponse,
} from "./http";

describe("http helpers", () => {
  it("maps a GameServiceError to its status and envelope", async () => {
    const response = serviceErrorResponse(new GameServiceError("NOT_YOUR_TURN", "Wait"));
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: { code: "NOT_YOUR_TURN", message: "Wait" } });
  });

  it("rethrows unknown errors", () => {
    expect(() => serviceErrorResponse(new TypeError("boom"))).toThrow(TypeError);
  });

  it("answers 401 for missing sessions", async () => {
    const response = unauthenticatedResponse();
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
  });

  it("parses JSON bodies and rejects garbage with 400", async () => {
    const good = new Request("http://x/", { method: "POST", body: JSON.stringify({ a: 1 }) });
    expect(await readJson(good)).toEqual({ a: 1 });
    const bad = new Request("http://x/", { method: "POST", body: "{nope" });
    const response = await readJson(bad);
    expect(response).toBeInstanceOf(Response);
    expect((response as Response).status).toBe(400);
  });

  it("describes errors for forms without leaking internals", () => {
    expect(describeServiceError(new GameServiceError("GAME_NOT_FOUND", "No such game"))).toBe(
      "No such game",
    );
    expect(describeServiceError(new Error("ECONNREFUSED 5432"))).toMatch(/try again/);
  });
});
