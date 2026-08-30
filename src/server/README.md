# server

Server-only code. Never imported by client components.

| Folder   | Responsibility                                                             |
| -------- | -------------------------------------------------------------------------- |
| `db/`    | Prisma client, `gameRepository`, `userRepository`, persistence errors      |
| `auth/`  | Guest sessions: signed HttpOnly cookie ↔ `users` row                       |
| `games/` | `GameService` — the authenticate → authorise → apply → persist → broadcast |
|          | pipeline, join codes, per-action RNG, deadline helpers                     |

Route handlers and Server Functions are thin: resolve the session, call the
service, map `GameServiceError` to a response (`http.ts`).

| Route                             | Purpose                                    |
| --------------------------------- | ------------------------------------------ |
| `GET  /api/games/:gameId/view`    | Caller's redacted `PlayerView` + code/host |
| `POST /api/games/:gameId/actions` | Submit a client action envelope            |
