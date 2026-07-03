# 03 — Feature Catalog

> Confidence: **High** unless noted. Sources: `src/components/{auth,chat,documents,settings}/`, `src/app/(auth)/`, `src/app/(dashboard)/`, `src/app/api/**`, `src/store/api/*`.

---

## Feature: Authentication

### Purpose
Let a person create a company account and sign in/out, establishing the JWT cookie session that scopes every subsequent request to their `companyId`.

### Business Value
Gatekeeps access and provides the tenant boundary (`companyId`) that every other feature relies on for data isolation.

### Screens
- `/login` — [`src/app/(auth)/login/page.tsx`](../src/app/(auth)/login/page.tsx) → renders `LoginForm`
- `/register` — [`src/app/(auth)/register/page.tsx`](../src/app/(auth)/register/page.tsx) → renders `RegisterForm`
- `/forgot-password` — [`src/app/(auth)/forgot-password/page.tsx`](../src/app/(auth)/forgot-password/page.tsx) → renders `ForgotPasswordForm` (**UI stub, no backend**)

### User Flow
1. Anonymous visitor hits `/` → middleware redirects to `/login` (no cookie) or `/chat` (cookie present).
2. **Register**: fill company name, email, password, confirm password → live `PasswordRules` checklist (≥8 chars, 1 uppercase, 1 number) → submit → `POST /api/auth/register` → on 201, cookie is set and client routes to `/chat`.
3. **Login**: email + password → `POST /api/auth/login` → on 200, cookie set, route to `/chat`.
4. **Logout** (from `Topbar`): `POST /api/auth/logout` → cookie cleared → route to `/login`.
5. **Forgot password**: submitting shows a local "coming in a later phase" toast; nothing is sent to the server.

### Components
`LoginForm`, `RegisterForm`, `ForgotPasswordForm`, `PasswordRules`, `AuthMarketingPanel` (static) — all in [`src/components/auth/`](../src/components/auth/).

### State Management
RTK Query mutations/queries only — `useLoginMutation`, `useRegisterMutation`, `useLogoutMutation`, `useGetMeQuery` ([`src/store/api/authApi.ts`](../src/store/api/authApi.ts)). No Redux slice for "current user" — every consumer that needs the current user re-queries `getMe` (cached/deduplicated by RTK Query).

### API Dependencies
`POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` — see [04 — API Catalog](04-api-catalog.md).

### Database Dependencies
`User` (email, passwordHash, companyId), `Company` (created together with `User` at registration).

### Permissions Required
None (public routes) for register/login/logout. `me` requires a valid session cookie.

### Navigation Entry Points
Root `/` (via middleware redirect), direct links from `Sidebar`/`Topbar` are not applicable (auth pages are outside the dashboard shell).

### Error Handling
- Register: `409` duplicate email, `400` Zod validation (password rules, company name length, password/confirm mismatch), `503` DB unavailable.
- Login: `401` invalid credentials (same error for wrong email or wrong password — does not leak which), `404` if the user's company record is somehow missing.
- All surfaced client-side via `getApiErrorMessage()` → `Toast`.

### Edge Cases
- Middleware only checks **cookie presence**, not JWT validity/expiry (`src/middleware.ts`) — an expired/tampered cookie still passes the page-level gate; the actual 401 only surfaces when an API call fails, at which point the UI does not automatically redirect to `/login` (no global 401 interceptor was found in `baseApi.ts`). **Confidence: Medium** — this is a plausible UX gap inferred from the code, not something exercised in a live run.
- `auth/me` cross-checks `user.companyId === session.companyId`, guarding against a token that references a company the user no longer belongs to (defensive, given there's currently no way for that mismatch to occur — one user per company for life).
- Register creates a `Company` (and provisions a real OpenAI Vector Store) **before** creating the `User` — if `User.create` fails after the company/vector-store are created, an orphaned `Company` + OpenAI vector store can be left behind (no transaction wraps the multi-step register flow). **Confidence: Medium** — inferred from missing `session`/transaction usage in `register/route.ts`; not observed as an actual failure.

### Future Improvement Opportunities
- Implement real password-reset (email flow).
- Add multi-user-per-company support with roles (owner/member).
- Wrap registration in a Mongo transaction or add cleanup/retry to avoid orphaned companies on partial failure.
- Add a global 401 handler (RTK Query `onQueryStarted`/base query wrapper) to force-redirect to `/login` on session expiry instead of relying on middleware's cookie-presence check.

---

## Feature: Document Management (Knowledge Base)

### Purpose
Let the company owner upload source documents that become the retrievable knowledge base for the chatbot.

### Business Value
This is the product's core value driver — without documents, the bot has nothing to ground answers in.

### Screens
`/documents` — [`src/app/(dashboard)/documents/page.tsx`](../src/app/(dashboard)/documents/page.tsx) → renders `DocumentsManager`.

### User Flow
1. Open `/documents` → `DocumentsManager` loads `GET /api/documents` → table of filename/type/size/status/uploaded-date.
2. Click "Upload" → `UploadDocumentModal` → drag-drop or file-picker → client validates (type/size) → submit → `POST /api/documents` (multipart).
3. New row appears with status **Processing** (pending); `DocumentsManager` starts a 3-second polling interval (`setInterval(refetch, 3000)`) while any document is pending.
4. Row status flips to **Ready** (success) or **Failed** (danger, with `errorMessage`) once OpenAI finishes ingest or the 60s timeout is hit.
5. Delete: confirm modal → `DELETE /api/documents/:id` → removed from OpenAI vector store + Mongo, row disappears.

### Components
`DocumentsManager`, `UploadDocumentModal` — [`src/components/documents/`](../src/components/documents/). Built from shared `Table`, `StatusPill`, `Modal`, `Skeleton` primitives.

### State Management
RTK Query — `useGetDocumentsQuery`, `useUploadDocumentMutation`, `useDeleteDocumentMutation` ([`src/store/api/documentsApi.ts`](../src/store/api/documentsApi.ts)), tag-invalidated (`Document/LIST` + per-id tags). Polling is implemented manually via `setInterval` + `refetch()`, not RTK Query's built-in `pollingInterval` option.

### API Dependencies
`GET /api/documents`, `POST /api/documents`, `DELETE /api/documents/:id`.

### Database Dependencies
`KnowledgeDocument` (companyId, filename, mimeType, openaiFileId, sizeBytes, status, errorMessage). Reads `Company.chunkingConfig` and `Company.openaiVectorStoreId` at upload time.

### Permissions Required
Authenticated session; all queries scoped to `session.companyId`.

### Navigation Entry Points
`Sidebar` nav item "Documents" (`/documents`), visible on every dashboard page.

### Error Handling
- Upload: `400` for missing/invalid file (wrong type, >20MB, empty), `404` if company record missing, ingestion failures are captured as `status:'failed'` + `errorMessage` on the document row rather than an HTTP error (the HTTP request still returns `201` even if OpenAI ingest ultimately fails asynchronously... actually the current implementation **awaits** ingestion synchronously, up to ~60s, before responding — see next section).
- Delete: `404` if document not found/not owned (tenant-scoped lookup), OpenAI-side deletion errors are swallowed (best-effort cleanup) so the Mongo row is still removed.

### Edge Cases
- **Upload request is synchronous and can take up to ~60 seconds** (polls OpenAI every 2s, up to 30 attempts) before the HTTP response returns — the modal / UI must tolerate a long-hanging request; the 3s client-side poll is a *backstop* for cases where the synchronous wait already resolved to `pending` for other reasons, but in practice the response usually already carries the final `ready`/`failed` status. **Confidence: Medium** — inferred from `ingest.ts` await chain in `POST /api/documents`; behavior not observed live.
- Deleting a document with `openaiFileId === ''` (i.e., a Mongo row created but never successfully attached, e.g. a `pending` row from a crashed request) skips the OpenAI cleanup call entirely and just deletes the Mongo row.
- No dedicated Zod schema for document upload — file validation is a plain function (`validateDocumentFile`), not part of the app's otherwise-consistent Zod validation layer.

### Future Improvement Opportunities
- Make ingestion asynchronous (return `202`/`pending` immediately, rely purely on client polling or a webhook/SSE push) to avoid long-hanging upload requests.
- Add a dedicated Zod schema for upload metadata for consistency with the rest of the validation layer.
- Surface per-document processing progress (currently binary pending/ready/failed with no percentage/step detail).
- Support additional file types beyond PDF/DOC/DOCX (e.g., TXT, Markdown, HTML, URLs).

---

## Feature: Settings (Company Configuration)

### Purpose
Let the owner tune how documents are chunked and how the bot behaves (persona, model, temperature).

### Business Value
Gives non-technical customers levers to improve answer quality/tone without engineering involvement — a key differentiator for a self-serve product.

### Screens
`/settings` — [`src/app/(dashboard)/settings/page.tsx`](../src/app/(dashboard)/settings/page.tsx) → renders `SettingsForm`.

### User Flow
1. Load `/settings` → `useGetCompanyConfigQuery` seeds a local form state (company name, email [read-only], chunking config, bot config) via `useEffect`.
2. Edit company name; toggle chunking strategy `auto`/`static` (reveals `maxChunkSizeTokens`/`chunkOverlapTokens` numeric inputs only for `static`); edit `systemPrompt` textarea; pick `model` from a fixed dropdown; drag `temperature` slider (0–2).
3. Submit → `PUT /api/company/config` → server-side Zod validation (including the cross-field rule: for `static` strategy, overlap ≤ half of max chunk size) → success re-renders with saved values; failure shows a `Toast` with the server's error message.

### Components
`SettingsForm` — [`src/components/settings/SettingsForm.tsx`](../src/components/settings/SettingsForm.tsx). Built from `Card`, `Input`, `Textarea`, `Skeleton`/`SkeletonText`, `Toast`.

### State Management
RTK Query — `useGetCompanyConfigQuery`, `useUpdateCompanyConfigMutation` ([`src/store/api/companyApi.ts`](../src/store/api/companyApi.ts)); local component `useState` mirrors server data for editable form fields (a common "controlled form seeded from query" pattern, not itself in Redux).

### API Dependencies
`GET /api/company/config`, `PUT /api/company/config`.

### Database Dependencies
`Company` (`name`, `chunkingConfig`, `botConfig`), cross-checked against `User.companyId`.

### Permissions Required
Authenticated session, scoped to the caller's own company (ownership double-checked server-side).

### Navigation Entry Points
`Sidebar` nav item "Settings" (`/settings`).

### Error Handling
`400` Zod validation (e.g., invalid model choice, temperature out of [0,2], overlap > half of max chunk size for static strategy), `404` if company/user mismatch, errors shown via `Toast` + retry affordance on initial load failure.

### Edge Cases
- `model` is restricted server-side to `BOT_MODEL_OPTIONS = ['gpt-4.1-mini','gpt-4.1','gpt-4o-mini','gpt-4o']` ([`src/lib/validation/company.ts`](../src/lib/validation/company.ts)) — the dropdown and the server enum must be kept in sync manually if new models are added.
- Changing `chunkingConfig` only affects **future** uploads — existing documents already ingested with the old chunking strategy are not reprocessed.
- `chunkingConfig`/`botConfig` are plain nested objects on the Mongoose schema, requiring an explicit `company.markModified('chunkingConfig')`/`markModified('botConfig')` call before `save()` — easy to forget when extending this route, since Mongoose won't auto-detect nested-object mutation otherwise.

### Future Improvement Opportunities
- Offer a "re-ingest all documents with new chunking settings" action.
- Preview/test the bot persona (system prompt + temperature) in a sandboxed chat before saving.
- Surface per-model cost/latency guidance in the UI.

---

## Feature: Chat (Conversational Q&A)

### Purpose
The core interaction surface: multi-threaded, streaming, RAG-grounded conversation with the company's knowledge base.

### Business Value
This is the feature end-users actually experience — the payoff of uploading documents and tuning settings.

### Screens
`/chat` — [`src/app/(dashboard)/chat/page.tsx`](../src/app/(dashboard)/chat/page.tsx) → renders `ChatWorkspace`.

### User Flow
1. Load `/chat` → `ChatWorkspace` loads `useGetThreadsQuery()`; auto-selects the first thread if none is active; loads its messages via `useGetThreadQuery(id)`.
2. Compose a message in `ChatComposer` (Enter to send, Shift+Enter for newline, live character counter capped at 10,000 chars) → on send, an optimistic user bubble renders immediately in `MessageList` while `useChatStream().sendMessage()` POSTs to `/api/chat` and consumes the SSE stream.
3. Tokens stream into a live "typing" bubble (blinking cursor) via `onToken` callback; on `onDone`, the bubble is finalized with token-usage caption; on `onError`, an error state surfaces.
4. `ChatComposer` calls `onTyping()` on keystroke → `useCompanyRealtime().emitTyping()` → other tabs of the same company see "Typing in another tab..." in `ChatRealtimeBar`.
5. `ChatRealtimeBar` also shows live `onlineCount` (sessions connected to the company's Socket.IO room) and the running token total for the thread.
6. `ThreadList` (sidebar): create new thread (`useCreateThreadMutation`), switch active thread, delete thread (`useDeleteThreadMutation`), with loading/error/empty states and a retry action.
7. Other tabs receive `message-created`/`thread-updated`/`thread-created`/`thread-deleted` Socket.IO events and refresh their `threadsApi`/`threadsApi` (per-thread) queries — except the actively-streaming thread's own messages are not refetched mid-stream (avoids clobbering the live render).

### Components
`ChatWorkspace` (orchestrator), `ThreadList`, `ChatRealtimeBar`, `ChatComposer`, `MessageList` — [`src/components/chat/`](../src/components/chat/).

### State Management
Mixed: RTK Query for thread CRUD (`threadsApi`), local `useState` in `ChatWorkspace` for `activeThreadId`/optimistic `localMessages`/`streamingContent`/`error`, and two custom hooks for non-RTK-Query transports: `useChatStream` (raw `fetch` + manual SSE parsing — RTK Query does not model streaming responses) and `useCompanyRealtime` (raw `socket.io-client` connection).

### API Dependencies
`GET /api/threads`, `POST /api/threads`, `GET /api/threads/:id`, `PATCH /api/threads/:id`, `DELETE /api/threads/:id`, `POST /api/chat` (SSE). Socket.IO events: `join-company`, `typing-start/stop`, `presence-update`, `thread-created/updated/deleted`, `message-created`.

### Database Dependencies
`Thread` (companyId, title), `Message` (companyId, threadId, role, content, promptTokens, completionTokens) — compound index `{threadId, createdAt}` for efficient ordered history reads. Reads `Company.botConfig` + `Company.openaiVectorStoreId` at send-time.

### Permissions Required
Authenticated session; every thread/message access scoped to `session.companyId` via `companyResourceFilter`.

### Navigation Entry Points
`Sidebar` nav item "Chat" (`/chat`) — also the default landing page after login/register (middleware redirects `/` → `/chat` when authenticated).

### Error Handling
- `429` with `Retry-After` header when the company exceeds 30 messages/minute (shared across all of that company's sessions/tabs, not per-user).
- `400` invalid thread id / message too long (>10,000 chars) or empty.
- `404` company or thread not found (or not owned by the caller's company).
- Mid-stream errors surface as an SSE `{type:'error', message}` frame rather than an HTTP error code (the HTTP response has already started streaming `200`).

### Edge Cases
- Rate limiting is **per company**, not per user — since today there's exactly one user per company this is moot, but it means a future multi-user company would share one 30-msg/minute budget across all its members.
- Rate limiter state is in-process memory (`Map`) — restarts or horizontal scaling reset/fragment the limit (see [02 — Architecture](02-architecture.md)).
- New threads default to the title `"New chat"` and are auto-renamed from the first message (truncated to 48 chars) — renaming only happens once, on the *first* message of a thread with the exact default title.
- If the SSE connection drops mid-stream (network blip, tab close), `useChatStream.stop()` aborts client-side, but the server-side persisted assistant message (if any was already written) and the client's in-memory `streamingContent` can diverge — no reconciliation/resume-stream mechanism exists. **Confidence: Medium** — inferred from the code structure; not exercised live.
- Multi-tab sync explicitly skips refetching the active thread's messages while `isStreaming` is true, to avoid overwriting the local streaming render — but this means a second tab's own optimistic state for the *same* thread could momentarily diverge from a third tab.

### Future Improvement Opportunities
- Resume/reconcile streams after disconnect.
- Per-user (not just per-company) rate limiting once multi-user support lands.
- Persist/display richer thread-level analytics (total tokens/cost per thread over time).
- Move LangGraph from a single-node passthrough to real multi-step orchestration (e.g., query rewriting, multi-tool use) now that the scaffold exists.

---

## Feature: Realtime Presence & Sync

### Purpose
Keep multiple browser tabs/sessions of the same company in sync (thread list, typing indicators, connected-session count) without manual refresh.

### Business Value
Improves perceived responsiveness and collaboration-readiness, laying groundwork for eventual multi-user support.

### Screens
Not a standalone screen — surfaces inside `/chat` via `ChatRealtimeBar` and the socket-driven refetches in `ChatWorkspace`/`ThreadList`.

### User Flow
See Chat feature above (steps 4–7).

### Components
`ChatRealtimeBar` (display), `useCompanyRealtime` hook (transport/logic) — no dedicated top-level screen component.

### State Management
Local hook state (`onlineCount`, `remoteTypingThreadId`) inside `useCompanyRealtime`; not in Redux.

### API Dependencies
None (Socket.IO only, not REST). Socket endpoint: `/socket.io` on the same origin/port as the Next.js app (via `server.ts`).

### Database Dependencies
None directly — presence is computed live from connected-socket counts (`io.in(room).fetchSockets().length`), not persisted.

### Permissions Required
**None currently enforced** — see the architectural gap noted in [02 — Architecture](02-architecture.md#realtime-socketio-architecture): any client can `join-company` with an arbitrary `companyId`.

### Navigation Entry Points
Automatic on mount of any dashboard page that uses `useCompanyRealtime` (currently only `ChatWorkspace`).

### Error Handling
No explicit reconnection-error UI; `socket.io-client`'s default reconnection behavior applies (not overridden in `useCompanyRealtime.ts`).

### Edge Cases
- Presence/typing are broadcast at the **company** level, not the **thread** level — the client filters typing events by `threadId` itself; a company with many concurrent threads would receive typing noise for threads the tab isn't viewing (filtered out client-side, not server-side).
- No socket auth (see architecture doc) is the most significant edge case/risk here.

### Future Improvement Opportunities
- Add socket handshake authentication (verify the JWT cookie before allowing `join-company`) to close the cross-tenant metadata leak.
- Scope typing/presence broadcast to the specific thread room server-side instead of the whole company room.
- Add a Socket.IO Redis adapter before horizontally scaling, so presence counts are accurate across multiple Node instances.

---

## Feature Matrix

| Feature | Screens | Primary API | Realtime | DB Models | Auth Required |
|---|---|---|---|---|---|
| Authentication | `/login`, `/register`, `/forgot-password` | `/api/auth/*` | No | User, Company | No (public) |
| Document Management | `/documents` | `/api/documents*` | No (polling) | KnowledgeDocument, Company | Yes |
| Settings | `/settings` | `/api/company/config` | No | Company, User | Yes |
| Chat | `/chat` | `/api/threads*`, `/api/chat` (SSE) | Yes (Socket.IO) | Thread, Message, Company | Yes |
| Realtime Presence & Sync | `/chat` (embedded) | — (Socket.IO only) | Yes | None (ephemeral) | No (gap) |
| Design System Showcase | `/design-system` | `/api/health` | No | None | No (public, listed as a public path in middleware) |

## Related Documents

- [01 — Product Overview](01-product-overview.md)
- [02 — Architecture](02-architecture.md)
- [04 — API Catalog](04-api-catalog.md)
- [05 — Data Flow & Database](05-data-flow.md)