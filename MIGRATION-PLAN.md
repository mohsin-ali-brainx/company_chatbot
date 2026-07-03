# Migration Plan: Split Next.js Monolith → NestJS Backend + Vite React Frontend

> **As-built layout.** The two apps live side by side under `company-chatbot-ai/`:
> `company-chatbot-backend/` (NestJS) and `company-chatbot-frontend/` (Vite). They
> remain independent apps (own `package.json`, deploys) — the shared parent folder
> is organizational only. See `MIGRATION-CONTEXT.md` for what was built and verified.

## Context

`company_chatbot` is today a single Next.js 15 app run through a custom Node server (`tsx watch server.ts`) that co-locates: the React UI (App Router pages + `src/components`), the API (`src/app/api/**` route handlers), a Socket.IO realtime server, Mongoose data access, OpenAI/vector-store integration, and the embeddable website widget. Everything talks over relative `/api` on one origin, and auth is a HttpOnly JWT cookie.

We want to **separate frontend and backend into two independent repositories** so they can be developed, scaled, and deployed on their own:

- **Backend** → **NestJS** (TypeScript), keeping Mongoose + Zod + OpenAI, exposing a clean REST + SSE + Socket.IO API.
- **Frontend** → **standalone Vite + React 19 + TypeScript SPA** with React Router, reusing the existing Redux Toolkit / RTK Query layer and Tailwind.

### Confirmed decisions

| Decision | Choice |
|---|---|
| Frontend stack | **Vite + React Router** SPA (reuse RTK Query + Tailwind) |
| Auth across origins | **Bearer token in localStorage** (JWT returned in login/register body, sent as `Authorization: Bearer`). No more cookies. |
| Repo layout | **Two separate repos**: `company-chatbot-backend` (NestJS) and `company-chatbot-frontend` (Vite). Shared types duplicated/copied, not a published package (revisit later if churn is high). |
| Widget hosting | **NestJS serves both** `/widget.js` (loader) and `/embed/:key` (HTML shell that boots the widget bundle). |

### Intended outcome

Two deployable repos with identical external behavior to today: the dashboard SPA calls the NestJS API over CORS with a Bearer token; realtime works over Socket.IO with token handshake auth; document upload, chat streaming, analytics, and the anonymous embeddable widget all function unchanged from the end-user's perspective.

---

## Guiding principles

- **Contract-preserving.** Keep every response shape, status code, and error envelope identical to the current Next handlers so the frontend port is mechanical. Reference: `src/lib/api-response.ts` (`jsonError`/`jsonSuccess`), the serializers in `src/lib/{threads,company}/serialize.ts`, `src/lib/documents/serialize.ts`, `src/lib/auth/serialize.ts`.
- **Reuse, don't rewrite.** Most `src/lib/**` and `src/models/**` code ports almost verbatim into Nest providers/schemas. Only cookie/session code (`lib/auth/session.ts`, `lib/auth/api.ts`), the cached-connection dance (`lib/db.ts`), the Web-stream SSE helper (`lib/chat/sse.ts`), and `global.io` (`lib/socket-server.ts`) get replaced.
- **Build the backend first, cut over the frontend last.** The existing Next app keeps working as the reference implementation until the NestJS API passes contract checks.

---

## PART A — Backend repo (`company-chatbot-backend`, NestJS)

### Phase 1 — Scaffold + cross-cutting foundation
- `nest new`, ESLint/Prettier, `tsconfig` matching current strictness.
- `@nestjs/config` with a Zod `env.validation.ts` asserting `MONGODB_URI`, `JWT_SECRET`, `OPENAI_API_KEY`, `VECTOR_BACKEND`, `PORT`, `SPA_ORIGIN`, `PUBLIC_APP_URL`, `WIDGET_ALLOWED_ORIGINS`.
- `DatabaseModule` via **`@nestjs/mongoose`** `forRootAsync` (replaces `lib/db.ts` — discard the `global.mongooseCache` pattern; Nest owns the connection).
- `common/`: `ZodValidationPipe` (wraps existing Zod schemas, `safeParse` → `BadRequestException` shaped like today's `jsonError`), global `AllExceptionsFilter` (maps `AuthError`/`ZodError` → HTTP, **guards on `res.headersSent`** so it never `res.json()` after an SSE stream started), `@CurrentUser()` decorator, `company-scope.util.ts` (from `lib/auth/scope.ts`).
- Port `lib/constants.ts` (drop `AUTH_COOKIE_*`).
- **Milestone:** app boots, connects to Mongo, `GET /health` returns 200 (port `src/app/api/health/route.ts`).

### Phase 2 — Data layer (schemas + config-type untangle)
- Move Mongoose schemas into `database/schemas/*.schema.ts` **unchanged** (keep `new Schema({...})` + `InferSchemaType`; do NOT rewrite as `@Schema()` decorators — the nested config blocks and sparse-unique `embedKey` are error-prone to hand-translate). Register via `MongooseModule.forFeature`.
- Untangle the config-type coupling: today `models/Company.ts` and `documents/ingest.ts` import `BotConfig`/`ChunkingConfig`/`WidgetConfig` types from `lib/validation/auth.ts`. Establish one direction: **Zod (`validation/`) is source of truth → `database/schemas/config-types.ts` re-exports `z.infer<>` types + the `default*Config` objects → schemas & ingest import from there.** No schema imports a Zod object just for a type.
- Keep `lib/validation/{auth,chat,company}` schemas verbatim.

### Phase 3 — Auth (Bearer) — *linchpin*
- `passport-jwt` strategy (Bearer extractor, verify with `JWT_SECRET`, attach `{userId, companyId, email}` — no DB lookup) + `JwtAuthGuard`.
- `AuthModule` controllers: `register`, `login` (return `{ token, ...toAuthResponse }` in **body** instead of setting a cookie), `me`, `logout` (now a 204 no-op). Reuse `lib/auth/password.ts`, `lib/jwt.ts`, `lib/auth/serialize.ts`. **Discard** `lib/auth/session.ts`, `lib/auth/api.ts`.
- **Verify:** curl register → login → `me` with `Authorization: Bearer <jwt>`.

### Phase 4 — Shared providers
- `OpenAiModule` (`@Global`): `OpenAiService` (from `lib/openai.ts` + `lib/openai-config.ts`; `isDevOpenAIKey` becomes a method computed once), `VectorStoreService` (from `lib/vector-store.ts` — **keep `ensureRealVectorStore` taking the loaded doc and saving it**).
- `RateLimitModule`: `RateLimitService` = `lib/rate-limit.ts` verbatim as an injectable singleton (`Map` as instance field). Keep the `check(key, max, windowMs)` interface so a Redis store can swap in later. Do **not** use `@nestjs/throttler` (can't express the `chat:<companyId>` and `public-chat:<embedKey>:<ip>` composite keys or the `Retry-After` + JSON body).

### Phase 5 — Stateless CRUD modules
Port straight request/response handlers (no streaming/sockets yet), preserving contracts:
- `ThreadsModule` — `GET/POST /threads`, `GET/PATCH/DELETE /threads/:id` (widget-thread exclusion filter intact). Serializer from `lib/threads/serialize.ts`.
- `CompanyModule` — `GET/PUT /company/config` (backfills embedKey via `ensureEmbedKey`). Serializer from `lib/company/serialize.ts`.
- `DocumentsModule` — `GET /documents`, `POST /documents` (multipart), `DELETE /documents/:id`. **Gotcha:** use `FileInterceptor` (multer `memoryStorage`, `limits.fileSize` = doc cap) → convert the buffer with OpenAI SDK **`toFile(buffer, filename, { type })`** before `files.create` (current code passes a Web `File`; multer gives a `Buffer`). Update `ingest.service` signature to `{ buffer, filename, mimeType, size }`.
- `AnalyticsModule` — `GET /analytics/widget` (Mongo aggregation, read-only).

### Phase 6 — Realtime (Socket.IO gateway)
- `ChatGateway` (`@WebSocketGateway({ path: '/socket.io', cors: { origin: SPA_ORIGIN } })`).
- **Bearer handshake auth:** verify `socket.handshake.auth.token` in `handleConnection`, attach to `socket.data.user`, disconnect if invalid; auto-join `company-<companyId>` from the token (don't trust client-sent id). Per-connection state (`joinedCompanyId`) lives on `socket.data`, not a closure (gateway is a singleton).
- `@SubscribeMessage` for `join-company` / `typing-start` / `typing-stop` (port from `server.ts`).
- `RealtimeService` holds the `Server` ref (bound in `afterInit`) and exposes the exact emit API from `lib/socket/emit.ts` (`emitThreadCreated/Updated/Deleted`, `emitMessageCreated`, `emitPresenceUpdate`). **No `global.io`.** Wire emits into `ThreadsModule`.

### Phase 7 — Chat SSE — *highest risk*
- `POST /chat` with **`@Res()` + `res.write`** (NOT `@Sse()` — it can't set arbitrary headers or match the `data: {json}\n\n` token/done/error protocol).
- Rewrite SSE helper for Node: `sse.util.ts` sets `Content-Type: text/event-stream`, `Cache-Control: no-cache, no-transform`, `flushHeaders()`, then `res.write('data: '+JSON.stringify(evt)+'\n\n')`, `res.end()` on done/error.
- Port `lib/chat/stream.ts` (OpenAI Responses API `file_search` + dev mock). Note `streamChatGraph` already bypasses the compiled LangGraph graph — porting is just moving `stream.ts`; **decide whether to keep `@langchain/langgraph` at all.**
- **Add OpenAI stream cancellation** (missing today): wire an `AbortController` to `res.on('close')` so abandoned streams stop consuming tokens / skip post-`end` DB writes.
- Preserve: rate-limit check (429 + `Retry-After`), persist user message → stream → persist assistant message + token usage → emit socket events.

### Phase 8 — Public widget module
- `POST/GET /public/chat` (anonymous, resolve by embedKey, per-`embedKey:ip` rate limit, SSE). **Header-ordering gotcha:** create/resolve the thread → `flushHeaders` with `X-Thread-Id` → stream tokens (headers must precede first chunk).
- `GET/OPTIONS /public/widget-config` (permissive CORS).
- `GET /widget.js` — controller returns the loader string, `Content-Type: application/javascript` (port `getPublicAppUrl`).
- `GET /embed/:key` — **HTML shell strategy:** resolve company server-side for availability (404/disabled → "Unavailable" HTML), else return HTML with `<div id="widget-root" data-embed-key>`, inline `window.__WIDGET_CONFIG__` = resolved `widgetConfig` (no-flash), and a `<script>` loading the Vite-built **widget bundle** (see Frontend Phase 12). Reproduce the `frame-ancestors *` CSP header (currently in `next.config.ts`).
- **Prefix gotcha:** `setGlobalPrefix('api', { exclude: ['widget.js', 'embed/:key', 'health'] })`.

### Phase 9 — CORS hardening + cleanup
- **Two CORS policies via a path-branching middleware:** `/api/public/*`, `/widget.js`, `/embed/:key` → reflect any origin; everything else → `SPA_ORIGIN` allowlist. **Both must set `exposedHeaders: ['X-Thread-Id']`** and allow `Authorization`. `credentials: false` everywhere (Bearer, no cookies).
- Exclude SSE routes from any `compression()` (or `res.flush()` per chunk; set `X-Accel-Buffering: no` behind nginx).
- Delete ported-by-reflex dead code: `session.ts`, `api.ts`, `db.ts`, `socket-server.ts`, cookie constants, logout cookie logic.

---

## PART B — Frontend repo (`company-chatbot-frontend`, Vite + React)

### Phase 10 — Scaffold + infra
- `npm create vite@latest` (react-ts). Port `tailwind.config.ts`, `postcss.config.mjs`, `globals.css`. Replace `next/font/google` (Inter) with `@fontsource/inter`, reproducing the `--font-inter` CSS variable.
- `VITE_API_URL` + `VITE_SOCKET_URL` env. Point RTK Query `baseApi` `baseUrl` at `VITE_API_URL` (from `/api`).
- **Auth transport swap:** RTK Query `prepareHeaders` → attach `Authorization: Bearer <token from localStorage>`; drop `credentials:'include'`. On login/register success, store the returned token in localStorage.
- Reuse `src/store/**` (RTK Query slices) almost verbatim — only baseUrl + headers change.

### Phase 11 — Routing, auth guards, feature port
- Replace App Router with **React Router**: routes for `/login`, `/register`, `/forgot-password`, `/chat`, `/documents`, `/analytics`, `/settings`.
- Replace `next/link` → `<Link>`, `next/navigation` (`useRouter`/`usePathname`) → `useNavigate`/`useLocation` in `Sidebar`, `Topbar`, auth forms. Drop `router.refresh()` (rely on RTK Query invalidation).
- Reimplement `middleware.ts` gating as a **client route guard**: since the token is in localStorage (readable) you can gate on its presence, then confirm via `GET /auth/me` (401 → clear token + redirect to `/login`).
- Port `src/components/**` largely unchanged (they're already isolated). Update the two raw-`fetch` SSE consumers:
  - `hooks/useChatStream.ts` → `fetch(`${VITE_API_URL}/chat`, { headers: Authorization })`, drop cookies.
  - `hooks/useCompanyRealtime.ts` → `io(VITE_SOCKET_URL, { path:'/socket.io', auth: { token } })` (handshake token instead of `withCredentials`).
- `SettingsForm` embed snippet + live `WidgetChat previewMode` preview: point snippet origin at the NestJS `PUBLIC_APP_URL`.

### Phase 12 — Widget bundle build entry
- Add a **second Vite build entry** (`widget.tsx` → `widget.[hash].js` + CSS) that renders only `WidgetChat`, reading `window.__WIDGET_CONFIG__` + `data-embed-key`, calling `/api/public/chat` + `/api/public/widget-config` on the NestJS origin.
- Port `WidgetChat.tsx` verbatim except the `next/font/google` import (Inter/Roboto → `@fontsource`, preserving the class-name behavior the component keys off).
- Deploy the widget bundle where the NestJS `/embed/:key` shell references it (NestJS `ServeStaticModule` at a stable path, or CDN with absolute URLs). Keeps iframe origin == API origin.

---

## PART C — Cutover

### Phase 13 — Integration, cutover, decommission
- End-to-end against staging: register/login (Bearer), thread CRUD, document upload → ready, dashboard chat streaming, realtime presence/typing, analytics, and the embeddable widget on a third-party test page (verify `X-Thread-Id` round-trip cross-origin + `frame-ancestors`).
- Flip DNS/hosts: SPA → static host (Vercel/Netlify/S3+CDN), API → Node host. Set final `SPA_ORIGIN`, `PUBLIC_APP_URL`, `WIDGET_ALLOWED_ORIGINS`.
- **Coordinated Socket.IO flip:** cookie→token handshake means old clients momentarily fail to connect; deploy API + SPA together.
- Retire the Next.js repo once parity is confirmed.

---

## Key gotchas (carry into implementation)

1. **SSE needs `@Res()`, not `@Sse()`** — for arbitrary headers (`X-Thread-Id`) and the custom `data:` protocol; `res.end()` yourself; exception filter must check `res.headersSent`.
2. **`exposedHeaders: ['X-Thread-Id']`** in CORS or the widget can't persist threads cross-origin.
3. **Multipart → OpenAI:** convert multer buffer via `toFile()`; enforce size cap at multer limit.
4. **Add `AbortController` on `res.close`** for both SSE paths (leak fix, not in current code).
5. **`setGlobalPrefix('api', { exclude: [...] })`** or `/widget.js`, `/embed/:key`, `/health` break.
6. **Gateway is a singleton** — per-socket state on `socket.data`, not closures.
7. **In-memory rate limit + Socket.IO rooms are per-process** — fine single-instance; needs Redis (`@socket.io/redis-adapter`, Redis rate store) to scale horizontally. Note as known limitation.
8. **`.env.local` currently holds a real-looking `OPENAI_API_KEY`** in the working tree — must stay server-side only; never reaches the Vite bundle.
9. **Two shared type sources** (separate repos) — the DTO/config types (`toAuthResponse`, `CompanyConfigResponse`, `WidgetConfig`, socket event types in `src/types/socket.ts`) must be kept in sync manually; consider a shared npm package if drift becomes painful.

---

## Verification

- **Backend, per phase:** curl/HTTPie against each endpoint comparing status + JSON body to the running Next app (the reference). Auth: register→login→`me` with Bearer. Chat: stream tokens, confirm `Retry-After` on rate limit, confirm assistant message + token usage persisted. Public chat: confirm `X-Thread-Id` header readable cross-origin.
- **Realtime:** a small socket.io-client script with a Bearer token in `auth` — confirm join, presence count, typing relay, and thread/message events.
- **Widget:** load `/widget.js` on a separate-origin static HTML page; confirm launcher + iframe render, config fetch succeeds, and a full anonymous conversation streams and persists.
- **Frontend:** run the SPA against staging API; walk every dashboard flow; run `tsc --noEmit` + `vite build` (incl. the widget entry) clean.
- **Parity gate before cutover:** every current user-facing behavior reproduced; then decommission Next.
