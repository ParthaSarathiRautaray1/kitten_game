import { z } from "zod";

/**
 * Stateless session tokens: `base64url(payload).base64url(hmac-sha256)`.
 *
 * Pure functions on top of Web Crypto so they are unit-testable and run on
 * any runtime. The cookie plumbing lives in `session.ts`.
 */

export const sessionPayloadSchema = z.object({
  userId: z.string().min(1),
  /** Epoch ms. */
  expiresAt: z.number().int().positive(),
});

export type SessionPayload = z.infer<typeof sessionPayloadSchema>;

const encoder = new TextEncoder();

async function hmacKey(secret: string, usage: "sign" | "verify"): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    [usage],
  );
}

function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64url");
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
  const decoded = Buffer.from(text, "base64url");
  // Copy into a plain ArrayBuffer: Web Crypto rejects views over SharedArrayBuffer-typed pools.
  const bytes = new Uint8Array(new ArrayBuffer(decoded.length));
  bytes.set(decoded);
  return bytes;
}

export async function signSessionToken(payload: SessionPayload, secret: string): Promise<string> {
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await hmacKey(secret, "sign");
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(body)));
  return `${body}.${toBase64Url(signature)}`;
}

/**
 * Returns the payload if the token is well-formed, correctly signed and not
 * expired at `now`; otherwise `null`. Signature comparison is constant-time
 * (delegated to `crypto.subtle.verify`).
 */
export async function verifySessionToken(
  token: string | undefined,
  secret: string,
  now: number = Date.now(),
): Promise<SessionPayload | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, signatureText] = parts as [string, string];
  const signature = fromBase64Url(signatureText);
  if (!signature || signature.length === 0) return null;

  const key = await hmacKey(secret, "verify");
  const valid = await crypto.subtle.verify("HMAC", key, signature, encoder.encode(body));
  if (!valid) return null;

  const bodyBytes = fromBase64Url(body);
  if (!bodyBytes) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bodyBytes));
  } catch {
    return null;
  }
  const result = sessionPayloadSchema.safeParse(parsed);
  if (!result.success) return null;
  if (result.data.expiresAt <= now) return null;
  return result.data;
}
