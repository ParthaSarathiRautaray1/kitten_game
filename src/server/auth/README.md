# server/auth

Guest identity. A visitor becomes a `users` row plus a signed, HttpOnly
`bd_session` cookie carrying `{ userId, expiresAt }`.

| File         | Contents                                                                         |
| ------------ | -------------------------------------------------------------------------------- |
| `token.ts`   | `signSessionToken` / `verifySessionToken` — HMAC-SHA256 over Web Crypto          |
| `session.ts` | `getSessionUser`, `createGuestSession`, `getOrCreateSessionUser`, `clearSession` |

Rules:

- Reading the session works anywhere on the server; **writing** the cookie only
  works in Server Functions and Route Handlers (Next.js restriction).
- `SESSION_SECRET` (≥ 32 chars) signs the cookie. It is required in production;
  development and test fall back to a fixed key so `npm run dev` works out of
  the box.
- The token holds only the user id. Display names are read from the database
  so renames take effect immediately.
