# Plan — Embeddable Website Chat Widget

> **Requirement (verbatim, team lead):** *"Would be good to have a small UI for bot as well where we can add it client's website via script etc."*
>
> Status: **scope CONFIRMED — Phase 1 MVP, iframe + loader.** No code changed yet.
>
> **Decisions (confirmed by team):**
> - **Theming:** small themable set — `primaryColor` + `welcomeMessage` + `botName` only.
> - **Conversations:** fire-and-forget — persist tagged `source:'widget'`, not shown in dashboard. No inbox in v1.
> - **Security posture:** open embedding in v1 (public key, any origin). Domain allowlist deferred to Phase 2.
> - **Visitor identity:** fully anonymous. No lead capture in v1.
> - **Technique:** iframe + loader script (per [§4](#4-recommended-architecture)).

---

## 1. TL;DR

Build an **embeddable chat widget**: a company (our customer) pastes a small `<script>` snippet into *their own* website, which renders a floating chat bubble. Their website visitors — anonymous, no login — chat with that company's RAG bot.

Today chat only exists **inside the authenticated dashboard** (cookie/JWT, single company user). A public widget is a genuinely new delivery channel and touches auth, CORS, data model, rate limiting, build/serve, and UI.

**Recommended approach — iframe + loader script** — keeps it far smaller than it first looks:
- The `<script>` is a ~40-line vanilla **loader** that injects a floating button + an `<iframe>`.
- The iframe `src` is a **page on our own domain** (`/embed/[embedKey]`) that reuses our existing React chat components.
- Because the chat UI runs *inside our iframe on our origin*, its `fetch` to the chat API is **same-origin → no CORS gymnastics** for the actual conversation. Cross-origin only applies to loading the script + framing, which browsers permit.
- **No separate JS bundler/build pipeline** — the iframe page is just another Next route.
- **No Socket.IO** for the widget — it only needs SSE token streaming, which the chat endpoint already does.

---

## 2. What the requirement means

Parsed:

| Phrase | Interpretation |
|---|---|
| "a small UI for bot" | A compact chat widget UI — a floating launcher button that opens a chat panel. |
| "where we can add it client's website" | It's embedded on the **customer company's external website**, consumed by *their* visitors (not our dashboard user). |
| "via script etc." | Delivered as a copy-paste `<script>` snippet (industry standard: Intercom/Crisp/Drift style). |

So two deliverables:
1. **The widget itself** — the embeddable bot UI that appears on client sites.
2. **A dashboard section** — where the operator gets the embed snippet (and, depending on scope, configures appearance / enables it).

**Confidence: High** on the shape (embeddable script widget). Product scope — persistence, configurability, security posture — is the variable; see [§11](#11-open-questions).

---

## 3. End result (definition of done)

**For the customer's website visitor:**
- A chat bubble appears in the corner of the client's site. Clicking opens a panel with a greeting.
- They type a question; the bot answers (streamed), grounded in that company's knowledge base + system prompt.
- Works cross-domain, no login, styled independently of the host page (no CSS bleed either way).

**For our dashboard operator:**
- A "Website Widget" section in Settings that shows the embed `<script>` snippet with a copy button, an enable/disable toggle, and (scope-dependent) basic appearance options.

**Non-goals for v1** (unless chosen in §11): live agent takeover, a full conversation inbox, multi-widget management, analytics dashboards.

---

## 4. Recommended architecture

```mermaid
flowchart TB
    subgraph Client["Client's website (external origin)"]
        Snippet["&lt;script src='https://us/widget.js'
data-embed-key='pk_...'&gt;"]
        Loader["widget.js loader:
floating button + iframe"]
        Iframe["&lt;iframe src='https://us/embed/pk_...'&gt;"]
    end

    subgraph Us["Our app (our origin)"]
        LoaderRoute["GET /widget.js
(static loader script)"]
        EmbedPage["/embed/[embedKey]
Next page — minimal chat UI,
NO dashboard chrome, NO auth cookie"]
        PublicAPI["POST /api/public/chat
resolves company by embedKey,
anonymous thread, per-IP rate limit, SSE"]
        RAG["ensureRealVectorStore + streamChatGraph
(existing RAG pipeline, company-scoped)"]
        DB[("MongoDB: Company / Thread / Message")]
    end

    Snippet --> LoaderRoute
    LoaderRoute --> Loader
    Loader --> Iframe
    Iframe --> EmbedPage
    EmbedPage -- "same-origin fetch (SSE)" --> PublicAPI
    PublicAPI --> RAG
    PublicAPI --> DB
    RAG --> DB
```

**Why iframe over inline/shadow-DOM injection:**
- Style + JS isolation for free (no clashes with the host site's CSS/globals).
- Lets the iframe be a normal Next page → **reuse existing components, no second build system**.
- Keeps the chat request same-origin (inside our iframe) → minimal CORS surface.
- Trade-off: iframes are slightly heavier and need explicit sizing/positioning handled by the loader. Acceptable and standard.

Alternative (inline script + Shadow DOM) is lighter-weight but requires a separate bundled JS artifact and careful style scoping — **not recommended for v1**.

---

## 5. Current state — exists / reusable / missing

From a full read of the codebase (`src/app/api/chat/route.ts`, `src/lib/auth/*`, `server.ts`, `next.config.ts`, `src/models/*`, `src/components/chat/*`, `src/lib/rate-limit.ts`).

**Exists / reusable:**
- **RAG pipeline is already cookie-independent internally** — [chat/route.ts:91-107](../../src/app/api/chat/route.ts#L91-L107) drives `streamChatGraph` + `ensureRealVectorStore(company)` off a *company document*, not a session. Reusable behind a public resolver. **(High)**
- **SSE streaming core** in [useChatStream.ts](../../src/hooks/useChatStream.ts) — plain `fetch` + stream parse, no Redux. Needs its endpoint path + auth parameterized. **(High)**
- **Presentational components** [MessageList.tsx](../../src/components/chat/MessageList.tsx) and [ChatComposer.tsx](../../src/components/chat/ChatComposer.tsx) — self-contained, reusable in the embed page. **(High)**

**Missing (must build):**
1. **Public identity** — no embed key / public id exists on `Company` ([Company.ts](../../src/models/Company.ts)); only Mongo `_id`. JWT is cookie+dashboard only ([jwt.ts](../../src/lib/jwt.ts), [session.ts](../../src/lib/auth/session.ts), `sameSite:lax httpOnly` → unusable third-party).
2. **Public anonymous chat endpoint** — [chat/route.ts:22](../../src/app/api/chat/route.ts#L22) hard-requires `requireApiAuth()` and a client-supplied `threadId` scoped to the authed company.
3. **Embed page + loader script** — single Next app, no static-JS route, no separate bundle ([next.config.ts](../../next.config.ts) is bare; [server.ts](../../server.ts) just delegates to Next).
4. **Data-model discriminator** — [Thread.ts](../../src/models/Thread.ts)/[Message.ts](../../src/models/Message.ts) have no `source`/`channel` or visitor id; widget threads would otherwise pollute the dashboard's thread list.
5. **Rate limiting** — [rate-limit.ts](../../src/lib/rate-limit.ts) is keyed **per-company, in-memory, single-process** ([route.ts:24](../../src/app/api/chat/route.ts#L24)). A public endpoint needs per-IP/per-visitor keying (and a shared store if multi-instance).
6. **Dashboard UI** — no widget settings section exists.
7. **CORS/framing controls** — no `Access-Control-Allow-Origin`/OPTIONS on API routes; prod Socket.IO `origin:false`. (Largely sidestepped by the iframe approach, except optional embed origin allowlisting — see §8.)

---

## 6. Scope & changes (recommended v1)

### 6.1 Data model
- **`Company`** ([models/Company.ts](../../src/models/Company.ts)) — add:
  - `embedKey: string` — public, non-secret identifier (e.g. `pk_<random>`), unique-indexed, generated at registration (and backfilled for existing companies via the self-heal pattern already used for vector stores).
  - `widgetConfig` sub-object — `enabled: boolean`, plus the confirmed small themable set: `primaryColor: string`, `welcomeMessage: string`, `botName: string`. (No position/avatar/etc. in v1.)
  - *(Deferred to Phase 2)* `allowedOrigins: string[]` for framing/origin allowlist — not built in v1 (open embedding).
- **`Thread`** ([models/Thread.ts](../../src/models/Thread.ts)) & **`Message`** ([models/Message.ts](../../src/models/Message.ts)) — add `source: 'dashboard' | 'widget'` (default `'dashboard'`), and `visitorId?: string` on Thread (anonymous session id from the widget's localStorage).
- **Dashboard thread queries** — filter to `source: 'dashboard'` so widget conversations don't appear in the operator's thread list (unless §11-Q2 chooses an inbox).

### 6.2 Public embed key resolver
- New helper `resolveCompanyByEmbedKey(embedKey)` (server-side) — validates + loads the company. Used by both the embed page and the public chat endpoint. **No JWT.**

### 6.3 Public chat endpoint — `POST /api/public/chat`
A sibling of [chat/route.ts](../../src/app/api/chat/route.ts) (rather than overloading it, to keep the authed path clean):
- Body: `{ embedKey, visitorId, threadId?, message }`.
- Resolve company via embed key (no `requireApiAuth`).
- Create/resolve an **anonymous thread** server-side (`source:'widget'`, `visitorId`) — never trust a client threadId across companies.
- Rate limit **per-IP + per-embedKey** (new keying in [rate-limit.ts](../../src/lib/rate-limit.ts)); tighter window than dashboard.
- Reuse `ensureRealVectorStore(company)` + `streamChatGraph` + `createSseStream` unchanged.
- **Skip** the dashboard Socket.IO emits (`emitMessageCreated`/`emitThreadUpdated`).
- Same-origin (called from our iframe) → CORS not required on this route. (If we ever allow non-iframe direct calls, add CORS + OPTIONS then.)

### 6.4 Embed page — `/embed/[embedKey]`
- A minimal Next route **outside** the `(dashboard)` group — no sidebar, no auth cookie, no store dependency on `/api/me`.
- Renders a widget-specific container (new, small) that composes `MessageList` + `ChatComposer` + a parameterized copy of the SSE logic from `useChatStream` (pointed at `/api/public/chat`, carrying `embedKey` + `visitorId`).
- Reads `widgetConfig` for theming + welcome message.
- Must **not** be blocked from being framed: set `Content-Security-Policy: frame-ancestors` appropriately (allow-all in v1, or the company's `allowedOrigins` per §11-Q3) and ensure no global `X-Frame-Options: DENY`.

### 6.5 Loader script — `GET /widget.js`
- Tiny vanilla JS served with long cache + correct `Content-Type`. Reads `data-embed-key` (and optional `data-*` overrides) from its own `<script>` tag.
- Creates a floating launcher button + an `<iframe src="/embed/<key>">`, handles open/close and responsive sizing, and postMessage-based height/close signalling between iframe and loader.
- Served via a Next route handler (simplest) or as a prebuilt file in `public/`.

### 6.6 Dashboard UI — "Website Widget" settings section
- New card in Settings (peer of the system-prompt section from the other plan):
  - The copy-paste snippet: `<script src="https://<our-domain>/widget.js" data-embed-key="pk_..."></script>`, with a copy button.
  - Enable/disable toggle (`widgetConfig.enabled`).
  - Appearance controls per §11-Q1.
  - A live preview (nice-to-have) — could embed the same `/embed/[key]` in an iframe.
- New RTK Query mutation/query to read/update `widgetConfig` (extend the existing company-config endpoint or add a dedicated one).

### 6.7 Rate limiting
- Add per-IP + per-embedKey keying for the public endpoint in [rate-limit.ts](../../src/lib/rate-limit.ts) (client IP from `x-forwarded-for` behind the proxy). Note existing limiter is **in-memory/single-process** — acceptable for one instance; flag Redis if we scale horizontally (also relevant to the abuse surface).

---

## 7. Build / serve
- **No new bundler needed** under the iframe approach — the embed page is a Next route; the loader is a small hand-written script served by a route handler. This is the main reason the iframe design is recommended.
- Requires a stable public base URL (the snippet hardcodes our domain). Add an env var (e.g. `PUBLIC_APP_URL`) so the dashboard renders the correct snippet per environment.

---

## 8. Security considerations
- **The embed key is public, not a secret** — it ships in client HTML. It only names a company; it must not grant dashboard access. Keep it distinct from the JWT.
- **Abuse surface**: a public endpoint invites spam/token-burn. Mitigations: per-IP rate limiting (§6.7), the company `enabled` flag as a kill switch, and optionally an origin/framing allowlist (§11-Q3). The blast radius is bounded — the bot only answers from the company's *own* knowledge base (no cross-tenant leakage, given existing company scoping), and can't reach authed data.
- **Framing**: set `frame-ancestors` deliberately on the embed page; ensure no global deny header blocks it.
- **PII/logging**: widget messages are stored under the company (`source:'widget'`). Confirm retention expectations (§11-Q2).

---

## 9. Phasing
- **Phase 1 (MVP):** embed key + resolver, `/api/public/chat`, `/embed/[key]` page, `/widget.js` loader, dashboard snippet + enable toggle, per-IP rate limit, `source` discriminator + dashboard filtering. Anonymous, minimal theming.
- **Phase 2 (polish):** appearance config UI + live preview, welcome message, origin allowlist, visitor persistence across sessions.
- **Phase 3 (optional, larger):** operator inbox to review/reply to widget conversations, analytics, lead capture — each is its own project.

---

## 10. Risks
- **Public endpoint = abuse/cost risk** — mitigated by rate limiting + enable flag; revisit shared-store limiting if scaled.
- **In-memory rate limiter** won't hold across multiple instances (pre-existing limitation, now more exposed).
- **Cross-browser iframe/theming** quirks (mobile viewport, positioning) — standard widget QA effort.
- **Scope creep** — "review conversations" / "lead capture" can balloon this; kept out of v1 pending §11.
- **No automated tests exist** for chat today — verification will be manual + type-check.

---

## 11. Open questions — RESOLVED

All confirmed by the team:
1. ~~Configurability?~~ → **Small themable set:** `primaryColor` + `welcomeMessage` + `botName`.
2. ~~Reviewable conversations?~~ → **Fire-and-forget.** Persist tagged `source:'widget'`; no dashboard inbox in v1.
3. ~~Security posture?~~ → **Open embedding** in v1; domain allowlist deferred to Phase 2.
4. ~~Visitor identity?~~ → **Fully anonymous;** no lead capture in v1.
5. ~~Embed technique?~~ → **iframe + loader** (§4).

Remaining implementation detail to settle at build time: env var name for the public base URL (proposing `PUBLIC_APP_URL`), and exact per-IP rate-limit numbers for the public endpoint.

---

## 12. Recommendation — CONFIRMED
Build the **Phase 1 MVP** as scoped: iframe + loader, fully anonymous, small themable set (color/welcome/bot name), fire-and-forget persistence, open embedding, per-IP rate limiting. Phase 2 (allowlist, richer theming, visitor persistence) and Phase 3 (inbox, lead capture, analytics) are explicitly out of scope for now. Ready to implement on request.
