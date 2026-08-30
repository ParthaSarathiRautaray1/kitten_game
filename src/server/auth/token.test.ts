import { describe, expect, it } from "vitest";
import { signSessionToken, verifySessionToken } from "./token";

const secret = "a-test-secret-that-is-long-enough-for-hmac";
const now = 1_700_000_000_000;

describe("session tokens", () => {
  it("round-trips a payload", async () => {
    const token = await signSessionToken({ userId: "u1", expiresAt: now + 1000 }, secret);
    expect(token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(await verifySessionToken(token, secret, now)).toEqual({
      userId: "u1",
      expiresAt: now + 1000,
    });
  });

  it("rejects expired tokens", async () => {
    const token = await signSessionToken({ userId: "u1", expiresAt: now }, secret);
    expect(await verifySessionToken(token, secret, now)).toBeNull();
  });

  it("rejects tampering with the payload or signature", async () => {
    const token = await signSessionToken({ userId: "u1", expiresAt: now + 1000 }, secret);
    const [body, sig] = token.split(".") as [string, string];
    const forgedBody = Buffer.from(
      JSON.stringify({ userId: "u2", expiresAt: now + 1000 }),
    ).toString("base64url");
    expect(await verifySessionToken(`${forgedBody}.${sig}`, secret, now)).toBeNull();
    expect(await verifySessionToken(`${body}.${sig.slice(0, -2)}AA`, secret, now)).toBeNull();
  });

  it("rejects tokens signed with another secret", async () => {
    const token = await signSessionToken({ userId: "u1", expiresAt: now + 1000 }, "other-secret");
    expect(await verifySessionToken(token, secret, now)).toBeNull();
  });

  it("rejects malformed input", async () => {
    expect(await verifySessionToken(undefined, secret, now)).toBeNull();
    expect(await verifySessionToken("", secret, now)).toBeNull();
    expect(await verifySessionToken("abc", secret, now)).toBeNull();
    expect(await verifySessionToken("a.b.c", secret, now)).toBeNull();
    expect(await verifySessionToken("not base64!.sig", secret, now)).toBeNull();
    expect(await verifySessionToken("bm90anNvbg.", secret, now)).toBeNull();
  });

  it("rejects a valid signature over a non-session payload", async () => {
    const body = Buffer.from(JSON.stringify({ hello: "world" })).toString("base64url");
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const sig = Buffer.from(
      await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)),
    ).toString("base64url");
    expect(await verifySessionToken(`${body}.${sig}`, secret, now)).toBeNull();
  });
});
