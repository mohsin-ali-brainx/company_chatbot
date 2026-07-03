# company-chatbot-backend

NestJS backend for the Company Chatbot platform — extracted from the original
Next.js monolith. Provides the REST + SSE + Socket.IO API consumed by the
`company-chatbot-frontend` SPA and the embeddable website widget.

## Stack

- NestJS 11 (Express platform)
- Mongoose (`@nestjs/mongoose`)
- Zod validation (reused schemas via a `ZodValidationPipe`)
- Bearer JWT auth (`passport-jwt`) — **no cookies**
- OpenAI Responses API + Vector Stores (dev-mocked when no real key)
- Socket.IO gateway (`@nestjs/websockets`) with token-handshake auth

## Getting started

```bash
npm install
cp .env.example .env   # then edit values
npm run start:dev      # watch mode
# or
npm run build && node dist/main.js
```

Requires MongoDB running (default `mongodb://localhost:27017/company_chatbot`).
With no `OPENAI_API_KEY` (or an `sk-test*` key), the app runs in **dev mode**:
vector stores / file ingestion / chat replies are mocked.

## Run & test

**Scripts**

```bash
npm run start:dev    # watch mode (tsx/nest) — http://localhost:4000
npm run build        # compile to dist/
npm run start:prod   # run compiled dist/main.js
npm run lint         # eslint
```

**Prerequisites**: MongoDB on `localhost:27017`. No OpenAI key needed — without one
(or with an `sk-test*` key) the app runs in **dev mode** and mocks vector stores,
file ingestion, and chat replies.

**Smoke test (curl).** With the server running:

```bash
B=http://localhost:4000

# 1. Health (public, un-prefixed)
curl -s $B/health

# 2. Register -> capture the Bearer token
EMAIL="demo$(date +%s)@example.com"
TOKEN=$(curl -s -X POST $B/api/auth/register -H 'Content-Type: application/json' \
  -d "{\"companyName\":\"Demo\",\"email\":\"$EMAIL\",\"password\":\"Password1\",\"confirmPassword\":\"Password1\"}" \
  | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')

# 3. Authenticated call
curl -s $B/api/auth/me -H "Authorization: Bearer $TOKEN"

# 4. Create a thread, then stream a chat reply (SSE)
TID=$(curl -s -X POST $B/api/threads -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"title":"New chat"}' \
  | node -pe 'JSON.parse(require("fs").readFileSync(0)).thread.id')
curl -sN -X POST $B/api/chat -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -H 'Accept: text/event-stream' \
  -d "{\"threadId\":\"$TID\",\"message\":\"hello\"}"

# 5. Widget: get the embed key, then fetch the public config + embed shell
EK=$(curl -s $B/api/company/config -H "Authorization: Bearer $TOKEN" \
  | node -pe 'JSON.parse(require("fs").readFileSync(0)).embedKey')
curl -s "$B/api/public/widget-config?embedKey=$EK"
curl -s "$B/embed/$EK" | head -c 400
```

Expected: `health` → `{"status":"ok",...}`; `me` → user+company JSON; chat → a stream
of `data: {"type":"token",...}` lines ending in `data: {"type":"done",...}`.

> There is no automated test suite yet (the scaffold's Jest e2e was removed). The
> curl script above is the intended smoke test; add Jest specs per module as needed.

## Environment

See `.env.example`. Key vars: `MONGODB_URI`, `JWT_SECRET`, `OPENAI_API_KEY`,
`SPA_ORIGIN` (CORS + Socket.IO allowlist), `PUBLIC_APP_URL` (this backend's public
origin, used to build the widget snippet + iframe src), `WIDGET_ALLOWED_ORIGINS`.

## Routes

All dashboard/API routes are under `/api`. Public, un-prefixed routes: `/health`,
`/widget.js`, `/embed/:key`.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | — | Create company+user, returns `{ token, ... }` |
| POST | `/api/auth/login` | — | Returns `{ token, ... }` |
| POST | `/api/auth/logout` | — | No-op (Bearer is stateless) |
| GET | `/api/auth/me` | Bearer | Current user+company |
| GET/POST | `/api/threads` | Bearer | List / create dashboard threads |
| GET/PATCH/DELETE | `/api/threads/:id` | Bearer | Thread detail / rename / delete |
| POST | `/api/chat` | Bearer | Dashboard chat (SSE stream) |
| GET/POST | `/api/documents` | Bearer | List / upload (multipart) documents |
| DELETE | `/api/documents/:id` | Bearer | Delete document |
| GET/PUT | `/api/company/config` | Bearer | Company settings incl. widget config |
| GET | `/api/analytics/widget` | Bearer | Widget usage rollups |
| GET/POST | `/api/public/chat` | embedKey | Anonymous widget chat (SSE, `X-Thread-Id`) |
| GET | `/api/public/widget-config` | embedKey | Cross-origin widget appearance |
| GET | `/widget.js` | — | Loader script for customer sites |
| GET | `/embed/:key` | — | Widget iframe HTML shell |
| GET | `/health` | — | DB + vector backend health |

Socket.IO: path `/socket.io`, authenticate via `io(url, { auth: { token } })`.
Rooms are `company-<id>`; server emits `thread-created/updated/deleted`,
`message-created`, `presence-update`, `typing-start/stop`.

## Notes

- Rate limiting and Socket.IO rooms are **in-memory / per-process** — needs a
  Redis store + `@socket.io/redis-adapter` before horizontal scaling.
- `zod` pinned to v3 and `openai` pinned to v4 to match the schemas/SDK calls
  ported verbatim from the original app.
- The `/embed/:key` shell loads the widget bundle from `/widget-assets/` — that
  bundle is built and served by the frontend repo (see its widget build entry).