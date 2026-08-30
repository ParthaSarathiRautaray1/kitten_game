import "server-only";

import { cookies } from "next/headers";
import { parseServerEnv } from "@/lib/env";
import { userRepository, type UserRecord } from "../db/user-repository";
import { signSessionToken, verifySessionToken } from "./token";

/**
 * Guest sessions.
 *
 * A visitor gets a `users` row and a signed, HttpOnly cookie carrying its id.
 * No passwords yet — the auth module can later attach credentials to the same
 * user row without changing anything here.
 *
 * `cookies().set` only works inside Server Functions and Route Handlers, so
 * `createGuestSession` must be called from one of those; reading works anywhere.
 */

export const SESSION_COOKIE = "bd_session";
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** Fixed key for development/test only; production requires SESSION_SECRET. */
const DEV_SECRET = "blast-deck-development-secret-do-not-use-in-production";

export interface SessionUser {
  readonly id: string;
  readonly name: string;
}

function sessionSecret(): string {
  const env = parseServerEnv();
  return env.SESSION_SECRET ?? DEV_SECRET;
}

/** The signed-in user, or `null` when there is no valid session cookie. */
export async function getSessionUserId(): Promise<string | null> {
  const store = await cookies();
  const payload = await verifySessionToken(store.get(SESSION_COOKIE)?.value, sessionSecret());
  return payload?.userId ?? null;
}

/** The signed-in user with their current display name, or `null`. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const userId = await getSessionUserId();
  if (!userId) return null;
  const user = await userRepository.findById(userId);
  return user ? toSessionUser(user) : null;
}

/** Create a guest user and sign them in. Server Functions / Route Handlers only. */
export async function createGuestSession(displayName: string): Promise<SessionUser> {
  const user = await userRepository.createGuest(displayName);
  await writeSessionCookie(user.id);
  return toSessionUser(user);
}

/** Existing session if valid, otherwise a fresh guest. Server Functions / Route Handlers only. */
export async function getOrCreateSessionUser(displayName: string): Promise<SessionUser> {
  const existing = await getSessionUser();
  if (existing) return existing;
  return createGuestSession(displayName);
}

/**
 * Like `getOrCreateSessionUser`, but also adopts a new display name typed by
 * a returning visitor. Server Functions / Route Handlers only.
 */
export async function ensureSessionUser(displayName: string): Promise<SessionUser> {
  const user = await getOrCreateSessionUser(displayName);
  if (user.name === displayName) return user;
  await userRepository.rename(user.id, displayName);
  return { id: user.id, name: displayName };
}

export async function clearSession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

async function writeSessionCookie(userId: string): Promise<void> {
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const token = await signSessionToken({ userId, expiresAt }, sessionSecret());
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    expires: new Date(expiresAt),
    path: "/",
  });
}

function toSessionUser(user: UserRecord): SessionUser {
  return { id: user.id, name: user.displayName };
}
