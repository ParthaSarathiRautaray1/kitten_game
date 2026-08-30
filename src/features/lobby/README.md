# features/lobby

Create a table, share its code, wait for friends, start.

| File               | Contents                                                                            |
| ------------------ | ----------------------------------------------------------------------------------- |
| `actions.ts`       | Server Functions: `lobbyAction` (create/join), `startGameAction`, `leaveGameAction` |
| `schemas.ts`       | Form validation (`parseLobbyForm`) and `LobbyFormState`                             |
| `lobby-form.tsx`   | Name + code form; two submit buttons carry the intent                               |
| `waiting-room.tsx` | Player list, invite URL, host-only Start (needs `minPlayers`), guest Leave          |

Flow:

```
/                 LobbyForm ──lobbyAction──► ensureSessionUser → GameService.create|join
                                             └──► redirect /game/:code
/game/:code       no session → /?code=…   (form pre-filled)
                  seated     → GameRoom (live via SSE): WaitingRoom | board placeholder
                  not seated → joinGame (invite link) or an explanation
```

Server Functions return expected failures as state (`useActionState`), and
call `redirect` outside `try/catch` because it works by throwing.
