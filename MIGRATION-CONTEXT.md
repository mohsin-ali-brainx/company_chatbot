# Migration Context & Handoff

This document captures **what was built, why, and how it was verified** when the
`company_chatbot` Next.js 15 monolith was split into `company-chatbot-backend`
(NestJS) and `company-chatbot-frontend` (Vite + React). It is the companion to
[MIGRATION-PLAN.md](./MIGRATION-PLAN.md) (the approved plan) — read that for the
phase-by-phase scope; read this for the decisions and current state.

## Confirmed decisions

| Decision | Choice | Why |
|---|---|---|
| Frontend stack | Vite + React Router SPA | Lightweight; dashboard is behind auth so SSR wasn't needed. Reused RTK Query + Tailwind verbatim. |
| Auth across origins | **Bearer JWT in `localStorage`** | Simpler cross-origin story than `SameSite=None` cookies; works on any host. |
| Repo layout | Two independent apps | Separate deploy/scale. (Now co-located under `company-chatbot-ai/` for convenience.) |
| Widget hosting | **Backend serves `/widget.js` + `/embed/:key`** | Keeps the public, cross-origin, framed widget on one stable origin. |
| ORM / validation | Keep **Mongoose** + **Zod** | Ported schemas/validators verbatim to minimize risk. |

## Architecture summary

- **Backend (NestJS 11, Express platform).** Feature modules: `Auth`, `Threads`,
  `Company`, `Documents`, `Analytics`, `Chat`, `PublicWidget`; shared globals:
  `Database` (`@nestjs/mongoose`), `OpenAi` (client + `VectorStore`), `RateLimit`,
  `Realtime` (Socket.IO gateway). Cross-cutting: `ZodValidationPipe`,
  `AllExceptionsFilter` (unifies `{ error }` and guards `res.headersSent`),
  `@CurrentUser()` decorator, path-branching CORS middleware.
- **Frontend (Vite + React 19).** React Router with `RequireAuth`/`RedirectIfAuthed`
  guards; RTK Query pointed at `VITE_API_URL` with a Bearer header; Socket.IO client
  with token handshake; Tailwind + self-hosted Inter (`@fontsource`). A second Vite
  build entry produces the embeddable **widget bundle** (`widget.js`/`widget.css`).

### Key mechanics preserved from the monolith
- Per-company OpenAI **Vector Store** with the `dev-vs-` self-heal
  (`ensureRealVectorStore`); dev-mode mock when no real key.
- Public **embed key** (`pk_…`) resolves a company anonymously; `ensureEmbedKey` backfill.
- `source: 'dashboard' | 'widget'` discriminator; dashboard thread list excludes widget threads.
- SSE chat protocol (`data: {token|done|error}\n\n`); public chat also returns `X-Thread-Id`.
- Per-company and per-`embedKey:ip` in-memory rate limiting.

## What changed vs. the monolith

- **Auth**: HttpOnly cookie → Bearer token in body/localStorage. `session.ts`/`api.ts`
  cookie code dropped; `logout` is now a stateless no-op.
- **DB**: `lib/db.ts` global connection cache → `@nestjs/mongoose` managed connection.
- **SSE**: Web `ReadableStream` → Express `res.write` via `@Res()` (Nest's `@Sse()`
  can't set `X-Thread-Id` or match the custom protocol). **Added** an `AbortController`
  wired to client disconnect (the monolith leaked OpenAI usage on abandoned streams).
- **Sockets**: `global.io` + cookie handshake → `@WebSocketGateway` + Bearer handshake
  auth; per-socket state on `socket.data`; company room auto-joined from the token.
- **Uploads**: Web `File` → multer buffer wrapped with OpenAI `toFile()`.
- **Config types**: the `models → validation` type coupling was untangled — Zod is the
  shape source of truth, `database/schemas/config-types.ts` re-exports types + defaults.
- **Routing/build**: App Router → React Router; `next/link`/`next/navigation`/`next/font`
  replaced; middleware gating → client route guards; `/embed` server component → a
  NestJS HTML shell that boots the widget bundle from `window.__WIDGET_CONFIG__`.

## Verification performed

**Backend** (curl against live MongoDB, dev-mock OpenAI): register→login→me (Bearer,
401/409/400 cases); threads CRUD + invalid-id 400; company config (embedKey backfill);
documents list; analytics rollup; **chat SSE** (token stream → done, title auto-set,
messages persisted, invalid-thread returns JSON not stream); **public widget chat**
(SSE + `X-Thread-Id`, visitor-scoped history); `widget.js` + `/embed/:key` (config
inlined, `frame-ancestors` CSP, unavailable states); **two-policy CORS** (`*` for
public/widget, SPA-origin echo for dashboard, disallowed origin blocked, OPTIONS 204);
`/widget-assets/*` static serving + embed shell references. `npm run build` clean.

**Frontend**: `tsc -b` clean; `npm run build` (dashboard) and `npm run build:widget`
(widget bundle) both succeed. Cross-repo: backend serves the built `widget.js`/`widget.css`
and font assets with correct MIME types; embed shell links them.

> Pins: `zod@^3` and `openai@^4` — matching the code ported verbatim (newer majors
> renamed `.errors`→`.issues` and `files.del`→`files.delete`).

## Known limitations

- **Rate limiting and Socket.IO rooms/presence are per-process** (in-memory). Before
  horizontal scaling, add a Redis store and `@socket.io/redis-adapter`.
- **Shared types are duplicated** across the two repos (DTOs, socket events, Zod
  schemas). Consider a shared package if drift becomes painful.
- `.env` files carry dev secrets — never commit real keys; keep them git-ignored.

## Remaining work (operational — not yet done)

1. **Live browser E2E** — run both dev servers and walk login → chat streaming →
   realtime presence/typing → document upload → widget on a third-party page.
2. **Deploy + DNS cutover** — set production `SPA_ORIGIN` / `VITE_API_URL` /
   `PUBLIC_APP_URL`; deploy API + SPA **together** (the cookie→token Socket.IO flip
   needs both live at once); deploy the widget bundle where the backend serves
   `/widget-assets` (or a CDN).
3. **Decommission** the original `company_chatbot` Next.js repo once parity is confirmed.

## Repos not yet committed

Neither new app has been `git init`-ed/committed yet — awaiting your go-ahead.