# Code Improvement Report

A best-practices audit of both apps in the `company-chatbot-ai` workspace, conducted
**2026-07-03** by static review of the codebases (no runtime testing). Findings are
grouped by area and prioritized **High / Medium / Low** by impact × likelihood. Every
item cites the file it was found in.

- [company-chatbot-backend (NestJS)](#backend--company-chatbot-backend)
- [company-chatbot-frontend (Vite + React)](#frontend--company-chatbot-frontend)
- [Cross-cutting](#cross-cutting-both-repos)
- [Recommended order of work](#recommended-order-of-work)

> **Scope note.** Several items (per-process rate limit / socket state, type duplication
> across repos) are already documented as known limitations in
> [MIGRATION-CONTEXT.md](./MIGRATION-CONTEXT.md). They're repeated here with concrete
> fixes because they're the ones that block production hardening.

---

## Backend — `company-chatbot-backend`

### 🔴 High

| # | Finding | Location | Fix |
|---|---|---|---|
| B1 | **No rate limiting on `login`/`register`.** Credential stuffing and password brute-force are unthrottled. Worse, `register` calls `createCompanyVectorStore` on every request, so an attacker can spam sign-ups to run up OpenAI cost + orphan vector stores. | `auth/auth.controller.ts`, `auth/auth.service.ts:57` | Apply the existing `RateLimitService` (or `@nestjs/throttler`) keyed by IP on both auth routes. |
| B2 | **Rate-limit IP is spoofable + `trust proxy` never set.** `getClientIp` reads `x-forwarded-for`/`x-real-ip` straight from headers; an attacker sends arbitrary values to get a fresh bucket per request, fully bypassing `public-chat:<embedKey>:<ip>`. | `public-widget/public-chat.controller.ts:18` | Enable a bounded `app.set('trust proxy', …)` in `main.ts`; derive IP from `req.ip`, not raw headers. |
| B3 | **Rate-limit `Map` never evicts.** One permanent entry per unique key; expired entries are reset-on-read but never deleted. With B2 this is a memory-exhaustion vector, and it's per-process so limits vanish once scaled out. | `ratelimit/rate-limit.service.ts:14` | Add a TTL sweep, or move to a Redis-backed store (the `check()` interface already isolates callers). |
| B4 | **Weak `JWT_SECRET` allowed + no revocation.** Schema only enforces `min(1)`; ships `change-me-in-production`. Tokens are 7-day and `JwtStrategy.validate` does no DB lookup, so a deleted/disabled user keeps access for 7 days; logout is a client-only no-op. | `config/env.validation.ts:10`, `auth/auth.module.ts:21`, `auth/jwt.strategy.ts:20` | Reject the placeholder + require a long secret when `NODE_ENV==='production'`; add shorter access tokens + refresh, or a token-version claim checked against the user. |
| B5 | **Chat history sends the *oldest* messages.** `.sort({ createdAt: 1 }).limit(50)` returns the earliest 50 turns — once a thread passes 50 messages the model loses all recent context. | `chat/chat.service.ts:68`, `public-widget/public-chat.service.ts:106` | Sort `-1`, `limit`, then reverse (or aggregate a `$slice` of the tail). |
| B6 | **No real tests; the one scaffold test is broken.** No `*.spec.ts` exist. `test/app.e2e-spec.ts` asserts `GET /` → 200 `"Hello World!"`, but the global prefix is `/api` so there's no root route — it's dead boilerplate. Multi-tenant scoping, rate limiting, SSE abort, and auth are untested. | `test/app.e2e-spec.ts:19` | Delete the boilerplate; unit-test `companyResourceFilter`, `RateLimitService`, `AuthService`, and the chat history/abort paths. |

### 🟡 Medium

- **Error-message leakage.** Raw `exception.message` (often Mongo/OpenAI text) is returned to clients on unhandled 500s, including into the SSE `error` event. → return a generic message on 500 in production, log detail server-side. `common/filters/all-exceptions.filter.ts:38`, `chat/chat.service.ts:119`, `public-widget/public-chat.service.ts:150`.
- **Health check always returns 200** even when `connection.readyState !== 1`; only a nested field flips. LB/k8s probes treat a DB-down instance as healthy. → throw `ServiceUnavailableException` (503) when disconnected. `health/health.controller.ts:24`.
- **`WIDGET_ALLOWED_ORIGINS` is dead config.** Public CORS is hardcoded `*` and never consults it; the gateway uses `cors:{origin:true}` with a never-done "tighten in Phase 9" comment. → implement the allowlist or remove the var; scope gateway CORS to `SPA_ORIGIN`. `common/middleware/cors.middleware.ts:19`, `realtime/chat.gateway.ts:26`.
- **File upload trusts client metadata + buffers fully in RAM.** Only extension/mimetype are validated (no magic-byte sniff); no multer `fileFilter`; 20 MB × concurrency held in memory. → verify file signature, add a `fileFilter`, consider disk/streaming. `documents/document.validation.ts`, `documents/documents.controller.ts:34`.
- **No Helmet / body-size limits / compression.** → add `helmet` and a JSON body limit (exclude SSE routes from compression).
- **`register` is not atomic.** `findOne` then `create` is a TOCTOU; the duplicate-key `E11000` isn't mapped, so a race surfaces as 500 instead of 409. If user creation fails after company + vector store were created, those orphan. → catch duplicate-key → `ConflictException`; use a transaction and/or roll back the vector store. `auth/auth.service.ts:52`.
- **Document ingestion blocks the request up to ~60s** (polls OpenAI `30 × 2s` inline) → risks proxy/client timeouts. Persist `pending` and process in a background job; client polls `GET /documents`. `documents/ingest.service.ts:68`.
- **No graceful shutdown.** `enableShutdownHooks()` is never called; no `OnModuleDestroy`. In-flight SSE, Mongoose, and Socket.IO aren't drained on SIGTERM. `main.ts`.
- **Globals `new`'d in bootstrap, not via DI.** `AllExceptionsFilter`/`ZodValidationPipe` can't inject `ConfigService` to branch prod vs dev. → register via `APP_FILTER`/`APP_PIPE`. `main.ts:19`.
- **Missing compound indexes.** Thread list queries `{companyId, source:{$ne:'widget'}}` sorted by `updatedAt`, analytics matches `{companyId, source, createdAt}` — only single-field indexes exist. → add compound indexes matching these access patterns. `threads/threads.service.ts:23`, `database/schemas/thread.schema.ts`.
- **TypeScript strictness largely off.** Only `strictNullChecks`; `strict:false`, `noImplicitAny:false`. Lint has `no-explicit-any` off and `no-floating-promises` at `warn`. → enable `"strict": true`, raise async-safety rules to `error`. `tsconfig.json:19`, `eslint.config.mjs:29`.
- **Minimal logging, no request tracing.** Only ≥500 errors logged; no correlation IDs / structured logs. → add a logging interceptor with request IDs (consider pino).

### 🟢 Low

- **SSE write loop lacks `try/finally`** — if `writeSseEvent` throws, `res.end()` is skipped and the `req.on('close')` listener lingers. `chat/chat.controller.ts:51`.
- **Dead LangChain deps** — `@langchain/langgraph` + `@langchain/openai` are pinned but imported nowhere (the graph was dropped). Remove. `package.json:23`.
- **No backend `.gitignore`** — a future `git add .` could commit `.env`/`dist`/`node_modules`.
- **Magic strings duplicated** — `'gpt-4.1-mini'`, `'You are a helpful assistant.'`, `'New chat'`, `'dev-vs-'`/`'pk_'`/`'sk-test'` scattered across services. Centralize in `config-types`/a constants file.
- **Serializer defaults diverge** from the canonical `default*Config` objects. `company/company.serializer.ts:13`.
- **Overlapping `widget/` and `public-widget/` modules** (two "embed" areas) increase navigation cost — consider consolidating.
- **`lint` script runs `--fix`** (mutating) — unsuitable for CI; add a non-mutating check.
- No Swagger / API versioning; `JwtModule` registered twice (auth + realtime).

### ✅ Already solid
Multi-tenant scoping (`companyResourceFilter` validates ObjectId, mitigating NoSQL `_id` injection, applied on every by-id route) · all inputs through Zod · SSE filter guards `res.headersSent` and both chat paths wire `AbortController` to `req 'close'` · bcrypt @ 12 rounds, passwords never serialized · env validated at boot with typed `ConfigService<Env,true>` · non-secret `pk_` embed key with `</script>`-breakout escaping · Mongoose `bufferCommands:false` + fast fail → 503.

---

## Frontend — `company-chatbot-frontend`

### 🔴 High

| # | Finding | Location | Fix |
|---|---|---|---|
| F1 | **JWT in `localStorage`.** Attached to every REST call, the SSE `fetch`, and the socket handshake; any XSS can exfiltrate it. Deliberate downgrade from the old HttpOnly cookie. | `lib/auth/token.ts:3`, `store/api/baseApi.ts:14` | Prefer an HttpOnly/Secure/SameSite cookie set by the backend; else keep token in memory only + refresh flow. At minimum add a CSP (see X1). |
| F2 | **No 401 interceptor in the base query.** Only `RequireAuth` reacts to 401, and only for `GET /auth/me`. Any *other* endpoint returning 401 mid-session never clears the token or redirects — the user sits on a broken page. | `store/api/baseApi.ts:8` | Wrap `baseQuery` so a 401 calls `clearAuthToken()` + redirects / `resetApiState`. |
| F3 | **Socket reconnect storm.** `useCompanyRealtime`'s effect deps include `onThreadsChange`/`onThreadMessagesChange`, but `ChatWorkspace` passes them as inline arrows. Since `setStreamingContent` fires every SSE token, the socket disconnects/reconnects on ~every token during a stream. | `hooks/useCompanyRealtime.ts:37`, `components/chat/ChatWorkspace.tsx:65` | Pass stable `refetchThreads`/`refetchThread` refs (or `useCallback`) — mirror the already-correct `onThreadDeleted`. |
| F4 | **`strict` mode is OFF.** App tsconfig enables only unused-locals/params — no `strict`, no `strictNullChecks`. Biggest type-safety gap (e.g. `getElementById('root')!`). | `tsconfig.app.json:1` | Enable `"strict": true`. |
| F5 | **No tests and no test tooling.** No `test` script, no vitest/jest/testing-library. SSE parsing, socket lifecycle, auth guards, and optimistic merging are all unverified. | `package.json:6` | Add Vitest + RTL; start with the extracted SSE parser, `validateDocumentFile`, `getApiErrorMessage`, `RequireAuth` branches. |

### 🟡 Medium

- **`useChatStream` never aborts on unmount.** No cleanup effect aborts `abortRef`, so leaving mid-stream keeps the reader running and setting state on an unmounted tree. → add `useEffect(() => () => controller.abort(), [])`. `hooks/useChatStream.ts:14`.
- **No Error Boundary.** Any render throw blanks the whole SPA. → wrap routes/`AppShell` in a boundary with a fallback. `main.tsx:8`.
- **No route-level code splitting.** All routes statically imported → single ~495 KB chunk. → `React.lazy` + `<Suspense>`. `App.tsx:1`.
- **`RequireAuth` lets users through on non-401 errors.** Network/500 on `/auth/me` falls through to `<Outlet />`, rendering protected UI unverified. → add an explicit error branch. `components/auth/AuthGuard.tsx:16`.
- **Logout can strand the user.** `await logout().unwrap(); navigate(...)` — a rejected logout throws before `navigate`, leaving an authenticated-looking but tokenless page (token cleared in the mutation's `finally`). → move `navigate` into `finally`/`catch`. `components/layout/Topbar.tsx:19`.
- **No Content-Security-Policy.** Given the localStorage-token model, CSP is the main compensating control; the widget also renders tenant `primaryColor`/`avatarUrl`. → add CSP (`img-src`/`style-src`). `index.html`.
- **Server state duplicated into component state.** `ChatWorkspace` copies cache into `localMessages`, appends optimistically, then manually `refetch`es on done + every socket event — bypasses RTK Query's tag model, risks divergence + redundant fetches. → use `updateQueryData` + `invalidateTags`. `components/chat/ChatWorkspace.tsx:22`.
- **`verbatimModuleSyntax:false`** in app config (node config says `true` — they disagree). Type-only imports leak as value imports (e.g. `import { FormEvent }`). → enable it and use `import type`. `tsconfig.app.json:14`.
- **Types & validation duplicate the backend** and will drift. → shared types package or generate from backend OpenAPI (`openapi-typescript`). `types/index.ts`, `lib/validation/*`.
- **Widget eagerly imports Inter + Roboto (all weights)** regardless of tenant `fontFamily` → bloats every embed (~1.9 MB). → load conditionally. `components/widget/WidgetChat.tsx:4`.
- **No vendor/manual chunking** in the main Vite config. → `manualChunks` or lazy routes. `vite.config.ts:6`.
- **oxlint has no exhaustive-deps rule** — exactly why F3 slipped through. → enable the react-hooks/correctness rule set. `.oxlintrc.json:4`.
- **Client zod schemas exist but aren't used in forms** (`LoginForm` sends raw; `SettingsForm` submits without parse) → enforce on submit or delete. `components/auth/LoginForm.tsx:20`, `components/settings/SettingsForm.tsx:99`.
- **Numeric inputs can submit `NaN`** (`Number(target.value)` on a cleared field, no clamp, schema not run). → guard `Number.isNaN`/clamp. `components/settings/SettingsForm.tsx:213`.
- **`SettingsForm` is a 666-line monolith.** → split into Profile/Chunking/BotConfig/WidgetConfig cards + a reducer or form library.
- **Modal lacks focus management** (no focus trap, no focus-on-open, no restore-on-close) — keyboard/SR users can tab behind the overlay. `components/ui/Modal.tsx:38`.
- **Auto-derived input ids can collide + errors not linked.** `id ?? label.toLowerCase()...` duplicates ids; error `<p>` has no `aria-describedby`/`aria-invalid`. → `useId()` + wire ARIA. `components/ui/Input.tsx:9`.

### 🟢 Low

- **No token expiry handling** — guards gate on presence only; decode `exp` to pre-empt. `lib/auth/token.ts`.
- **`RedirectIfAuthed` extra redirect hop** with a stale token (`/login` → `/chat` → 401 → back). `components/auth/AuthGuard.tsx:36`.
- **Guards read token non-reactively** (direct `localStorage`, no cross-tab `storage` listener). `components/auth/AuthGuard.tsx:9`.
- **Smooth-scroll on every token** → janky competing animations; use `behavior:'auto'` while streaming. `ChatWorkspace.tsx:88`, `WidgetChat.tsx:178`.
- **Dead `'use client'` directives** in 10 files (Next.js leftovers) + a `@next/next` eslint-disable + dead `fontFamilyClassName()`. Remove. `WidgetChat.tsx:25`.
- **Duplicated SSE parser** in `useChatStream.ts:52` and `WidgetChat.tsx:226` → extract shared `parseSseStream` (also aids testing).
- **Scattered magic strings** (`cw_auth_token`, `cw_visitor_id`, theme hex values). Centralize.
- **`ImportMetaEnv` overstates guarantees** — `VITE_API_URL` typed required but `env.ts` has a `||` fallback. `env.d.ts:4`.
- **Toast uses `role="status"`** for errors — should be `role="alert"`. `components/ui/Toast.tsx:27`.
- Widget textarea has no `aria-label`; loading button drops its label (no `aria-busy`). `WidgetChat.tsx:373`, `components/ui/Button.tsx:44`.

### ✅ Already solid
No `dangerouslySetInnerHTML` anywhere (messages rendered as text) · every `localStorage` access try/caught (private-mode safe) · no secrets in bundle · `StoreProvider` creates store once via `useRef` · textbook RTK Query tag design (per-id + `LIST`) · `injectEndpoints` per domain · typed hooks via `withTypes` · discriminated-union `ChatStreamEvent` + strongly-typed socket events · no `any` in `src/` · `useCompanyRealtime` cleans up socket + typing timeout on unmount · `StrictMode` on · stable `key`s · `devTools` gated on non-prod · self-hosted fonts.

---

## Cross-cutting (both repos)

- **X1 — Content-Security-Policy** is the shared compensating control for the localStorage-token model: Helmet on the backend (B: Helmet finding) + a CSP that governs the SPA and widget. Do these together.
- **X2 — Shared contract.** Types (DTOs, socket events) and Zod schemas are hand-duplicated across the repos and *will* drift (F: types-duplicate, B: config-types). Decide now: a shared npm package, or generate the frontend types from the backend's OpenAPI schema.
- **X3 — Horizontal scale.** Rate-limit buckets (B3) and Socket.IO presence are per-process. Both need a Redis-backed store + `@socket.io/redis-adapter` before running more than one instance. Already flagged in MIGRATION-CONTEXT.
- **X4 — Test culture.** Neither app has a working test. Stand up a runner in each (Jest specs backend, Vitest + RTL frontend) and gate CI on it.

---

## Recommended order of work

1. **Security must-fix before any deploy:** B1 (auth rate limit), B2/B3 (IP spoofing + Map leak), B4 (JWT secret/revocation), F2 (401 interceptor), X1 (Helmet + CSP). These are cheap and close real holes.
2. **Correctness bugs users will hit:** B5 (oldest-messages history — likely already degrading long chats), F3 (socket reconnect storm), F(useChatStream unmount abort), F(Error Boundary).
3. **Guardrails so regressions don't recur:** F4/B (enable `strict`), F(oxlint exhaustive-deps), X4 (test runner + first specs), B6 (delete broken e2e).
4. **Hardening & scale:** B(graceful shutdown), B(compound indexes), B(background ingestion), X3 (Redis), F(code splitting + widget font trimming).
5. **Cleanup / maintainability:** dead LangChain deps, `'use client'` leftovers, magic-string centralization, `SettingsForm` split, X2 (shared contract).

> None of these are blocking the current dev-mode workflow — the apps build, typecheck,
> and run. Treat §1–2 as the pre-production checklist and §3–5 as ongoing quality work.