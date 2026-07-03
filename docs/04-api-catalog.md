# 04 — API Catalog

> Confidence: **High**. Sources: all files under [`src/app/api/`](../src/app/api/), [`src/lib/auth/api.ts`](../src/lib/auth/api.ts), [`src/lib/api-response.ts`](../src/lib/api-response.ts), [`src/lib/validation/`](../src/lib/validation/).

## Conventions

- **Base URL (client)**: `/api` — set once in [`src/store/api/baseApi.ts`](../src/store/api/baseApi.ts) (`fetchBaseQuery({ baseUrl: '/api', credentials: 'include' })`).
- **Success envelope**: raw JSON payload, no wrapper (`jsonSuccess(data, status)` → `NextResponse.json(data, {status})`).
- **Error envelope**: `{ "error": string }` on every non-2xx response (`jsonError(message, status)`), consumed client-side by `getApiErrorMessage()`.
- **Auth**: httpOnly cookie `auth_token` (JWT, `HS256`, 7-day expiry). `src/middleware.ts` excludes `/api/*` from its matcher — **every route enforces its own auth**, either via `requireApiAuth()` (throws `AuthError`, caught → `401`) or, for `auth/me`, an inline `getAuthSession()` check.
- **Validation**: request bodies validated with Zod via `parseBody(schema, body)`; failures return `400` with a comma-joined list of Zod error messages.
- **Tenant scoping**: any route taking a resource `:id` (documents, threads) uses `companyResourceFilter(companyId, id)` — validates the id is a Mongo ObjectId and folds `companyId` into the query filter, so cross-tenant access returns `400` (invalid id) or `404` (not found), never another tenant's data.
- **DB unavailability**: routes that hit Mongo catch connection errors (`isDatabaseConnectionError`) and return `503` with a friendly message instead of a raw `500`.

## Route Summary

| Method | Path | Auth | Rate Limit | Purpose |
|---|---|---|---|---|
| POST | `/api/auth/register` | Public | No | Create company + user, provision vector store |
| POST | `/api/auth/login` | Public | No | Authenticate, set session cookie |
| POST | `/api/auth/logout` | Public | No | Clear session cookie |
| GET | `/api/auth/me` | Session | No | Return current user + company |
| GET | `/api/company/config` | Session | No | Read chunking/bot config |
| PUT | `/api/company/config` | Session | No | Update company name/chunking/bot config |
| GET | `/api/documents` | Session | No | List knowledge documents |
| POST | `/api/documents` | Session | No | Upload + ingest a document |
| DELETE | `/api/documents/:id` | Session | No | Delete a document |
| GET | `/api/health` | Public | No | Liveness / dependency status |
| GET | `/api/threads` | Session | No | List chat threads |
| POST | `/api/threads` | Session | No | Create a chat thread |
| GET | `/api/threads/:id` | Session | No | Get thread + all messages |
| PATCH | `/api/threads/:id` | Session | No | Rename a thread |
| DELETE | `/api/threads/:id` | Session | No | Delete a thread + its messages |
| POST | `/api/chat` | Session | **Yes — 30/min per company** | Send message, stream grounded reply (SSE) |

---

## `POST /api/auth/register`

**File**: [`src/app/api/auth/register/route.ts`](../src/app/api/auth/register/route.ts)

**Request** (`registerSchema`):
```ts
{ companyName: string /* min 2 */, email: string /* valid email */, password: string /* min 8, ≥1 upper, ≥1 digit */, confirmPassword: string /* must equal password */ }
```

**Response 201** (`AuthResponse`):
```ts
{ user: { id, email, companyId }, company: { id, name, openaiVectorStoreId } }
```

**Errors**: `400` validation, `409` email already registered, `404` company lookup failure (defensive, not normally reachable), `503` DB down, `500` unexpected.

**Consumers**: `RegisterForm.tsx` via `useRegisterMutation`.

**Security notes**: password hashed with bcrypt (12 rounds) before storage; a real OpenAI Vector Store is provisioned synchronously as part of this request (or a fake id in dev mode) — this is the slowest step of the whole flow.

---

## `POST /api/auth/login`

**File**: [`src/app/api/auth/login/route.ts`](../src/app/api/auth/login/route.ts)

**Request** (`loginSchema`): `{ email: string, password: string /* non-empty */ }`

**Response 200**: `AuthResponse` (same shape as register).

**Errors**: `401` invalid credentials (identical message for unknown email vs. wrong password — does not leak which), `404` company record missing, `503` DB down.

**Consumers**: `LoginForm.tsx` via `useLoginMutation`.

---

## `POST /api/auth/logout`

**File**: [`src/app/api/auth/logout/route.ts`](../src/app/api/auth/logout/route.ts)

**Request**: none. **Response 200**: `{ success: true }`. No DB call — cookie-only.

**Consumers**: `Topbar.tsx` via `useLogoutMutation`.

---

## `GET /api/auth/me`

**File**: [`src/app/api/auth/me/route.ts`](../src/app/api/auth/me/route.ts)

**Auth**: inline `getAuthSession()` (not `requireApiAuth`) — `401` if no/invalid session cookie, and also `401` if the loaded `User.companyId` no longer matches the JWT's `companyId` claim (stale/forged-token defense).

**Response 200**: `MeResponse` (alias of `AuthResponse`).

**Errors**: `401` unauthorized, `404` company not found, `500` unexpected.

**Consumers**: `Topbar.tsx`, `ChatWorkspace.tsx`, `design-system` page — via `useGetMeQuery`.

---

## `GET /api/company/config`

**File**: [`src/app/api/company/config/route.ts`](../src/app/api/company/config/route.ts)

**Auth**: `requireApiAuth()`.

**Response 200** (`CompanyConfigResponse`):
```ts
{
  companyName: string, email: string,
  chunkingConfig: { strategy: 'auto'|'static', maxChunkSizeTokens: number, chunkOverlapTokens: number },
  botConfig: { systemPrompt: string, model: string, temperature: number }
}
```

**Errors**: `401`, `404` (user/company mismatch), `500`.

**Consumers**: `SettingsForm.tsx` via `useGetCompanyConfigQuery`.

---

## `PUT /api/company/config`

**File**: [`src/app/api/company/config/route.ts`](../src/app/api/company/config/route.ts)

**Auth**: `requireApiAuth()`.

**Request** (`updateCompanyConfigSchema`):
```ts
{
  companyName: string /* min 2 */,
  chunkingConfig: { strategy: 'auto'|'static', maxChunkSizeTokens: int[100,4096], chunkOverlapTokens: int>=0 },
  botConfig: { systemPrompt: string /* min 1 */, model: 'gpt-4.1-mini'|'gpt-4.1'|'gpt-4o-mini'|'gpt-4o', temperature: number[0,2] }
}
```
Cross-field rule: if `strategy === 'static'`, `chunkOverlapTokens <= maxChunkSizeTokens / 2`.

**Response 200**: `CompanyConfigResponse` (updated values).

**Errors**: `400` validation, `401`, `404`, `500`.

**Consumers**: `SettingsForm.tsx` via `useUpdateCompanyConfigMutation`.

**Implementation note**: nested object fields require explicit `company.markModified('chunkingConfig')`/`markModified('botConfig')` before `.save()` — Mongoose does not auto-track mutation of plain nested objects.

---

## `GET /api/documents`

**File**: [`src/app/api/documents/route.ts`](../src/app/api/documents/route.ts)

**Auth**: `requireApiAuth()`.

**Response 200**: `{ documents: KnowledgeDocument[] }` where each item is `{ id, companyId, filename, mimeType, sizeBytes, status: 'pending'|'ready'|'failed', errorMessage?, createdAt, updatedAt }`, sorted newest-first.

**Consumers**: `DocumentsManager.tsx` via `useGetDocumentsQuery` (also polled every 3s client-side while any document is `pending`).

---

## `POST /api/documents`

**File**: [`src/app/api/documents/route.ts`](../src/app/api/documents/route.ts)

**Auth**: `requireApiAuth()`.

**Request**: `multipart/form-data`, field `file` (File). Validated by `validateDocumentFile()` (not Zod): non-empty, ≤ 20MB, extension in `.pdf/.doc/.docx`, MIME type in the matching allow-list.

**Flow**: creates a `pending` `KnowledgeDocument` → calls `ingestDocumentToVectorStore()` which (in production mode) uploads the file to OpenAI (`files.create`), attaches it to the company's vector store with the company's chunking strategy (`vectorStores.files.create`), and polls for completion (up to 30 × 2s = 60s) → persists final `status`/`openaiFileId`/`errorMessage`.

**Response 201**: `{ document: KnowledgeDocument }` (reflects final status — `ready` or `failed` — in the common case where ingestion completes within the polling window).

**Errors**: `400` missing/invalid file, `401`, `404` company not found, `500` unexpected.

**Consumers**: `UploadDocumentModal.tsx` via `useUploadDocumentMutation`.

**Sequence diagram**: see [02 — Architecture, RAG Pipeline](02-architecture.md#rag-pipeline-retrieval-augmented-generation).

---

## `DELETE /api/documents/:id`

**File**: [`src/app/api/documents/[id]/route.ts`](../src/app/api/documents/[id]/route.ts)

**Auth**: `requireApiAuth()`. `:id` resolved via `companyResourceFilter(companyId, id)`.

**Flow**: loads the document (tenant-scoped) → if it has an `openaiFileId`, removes it from the OpenAI vector store and deletes the OpenAI file (`removeDocumentFromVectorStore`, best-effort — errors swallowed) → deletes the Mongo row.

**Response 200**: `{ success: true }`.

**Errors**: `400` invalid id, `401`, `404` not found/not owned, `500`.

**Consumers**: `DocumentsManager.tsx` via `useDeleteDocumentMutation`.

---

## `GET /api/health`

**File**: [`src/app/api/health/route.ts`](../src/app/api/health/route.ts)

**Auth**: none (public).

**Response 200** (always 200 — never errors to the caller):
```ts
{ status: 'ok', timestamp: string /* ISO */, services: { database: 'connected'|'disconnected', vectorBackend: string } }
```

**Consumers**: `design-system` page (`useGetHealthQuery`, defined in `baseApi.ts` directly rather than a feature-specific slice) — useful as an uptime/monitoring probe.

---

## `GET /api/threads`

**File**: [`src/app/api/threads/route.ts`](../src/app/api/threads/route.ts)

**Auth**: `requireApiAuth()`.

**Response 200**: `{ threads: ChatThread[] }`, sorted by `updatedAt` descending, capped at 100.

**Consumers**: `ChatWorkspace.tsx` via `useGetThreadsQuery`.

---

## `POST /api/threads`

**File**: [`src/app/api/threads/route.ts`](../src/app/api/threads/route.ts)

**Auth**: `requireApiAuth()`.

**Request** (`createThreadSchema`, optional body — malformed/absent JSON falls back to `{}`): `{ title?: string /* 1-120 chars, trimmed, default 'New chat' */ }`.

**Response 201**: `{ thread: ChatThread }`. Also emits Socket.IO `thread-created` to the company room.

**Consumers**: `ChatWorkspace.tsx` via `useCreateThreadMutation`.

---

## `GET /api/threads/:id`

**File**: [`src/app/api/threads/[id]/route.ts`](../src/app/api/threads/[id]/route.ts)

**Auth**: `requireApiAuth()`, `:id` via `companyResourceFilter`.

**Response 200**: `{ thread: ChatThread, messages: ChatMessage[] }` — **all** messages for the thread, unordered-limit-free (`sort({createdAt:1})`, no `.limit()`).

**Errors**: `400` invalid id, `401`, `404`, `500`.

**Consumers**: `ChatWorkspace.tsx` via `useGetThreadQuery`.

---

## `PATCH /api/threads/:id`

**File**: [`src/app/api/threads/[id]/route.ts`](../src/app/api/threads/[id]/route.ts)

**Auth**: `requireApiAuth()`, `:id` via `companyResourceFilter`.

**Request** (`updateThreadSchema`): `{ title: string /* 1-120 chars, trimmed */ }`.

**Response 200**: `{ thread: ChatThread }`. Also emits Socket.IO `thread-updated`.

**Consumers**: not currently wired to any UI action found in `ChatWorkspace`/`ThreadList` — the RTK Query mutation (`useUpdateThreadMutation`) exists in `threadsApi.ts` but no component was observed calling it (there is no rename-thread UI affordance in `ThreadList.tsx`). **Confidence: Medium** — based on the components inventoried; a rename UI may exist elsewhere and was missed, but no such control was found.

---

## `DELETE /api/threads/:id`

**File**: [`src/app/api/threads/[id]/route.ts`](../src/app/api/threads/[id]/route.ts)

**Auth**: `requireApiAuth()`, `:id` via `companyResourceFilter`.

**Flow**: deletes all `Message`s for the thread, then the thread itself. Emits Socket.IO `thread-deleted`.

**Response 200**: `{ success: true }`.

**Consumers**: `ThreadList.tsx` (delete button) via `useDeleteThreadMutation`.

---

## `POST /api/chat`

**File**: [`src/app/api/chat/route.ts`](../src/app/api/chat/route.ts)

**Auth**: `requireApiAuth()`. **Rate limit**: `checkRateLimit('chat:' + companyId, 30, 60_000)` — in-memory, fixed-window, per-company. On exceed: `429` with `Retry-After` header (seconds until window reset).

**Request** (`chatRequestSchema`): `{ threadId: string, message: string /* 1-10000 chars, trimmed */ }`.

**Response**: `200`, `Content-Type: text/event-stream`. Streamed SSE frames (`ChatStreamEvent` union):
```ts
{ type: 'token', content: string }
{ type: 'done', messageId: string, usage: { promptTokens: number, completionTokens: number } }
{ type: 'error', message: string }   // emitted mid-stream if the handler throws after headers are sent
```

**Pre-stream errors**: `400` invalid body/thread id, `401`, `404` company/thread not found, `429` rate limited, `500`.

**Side effects**: persists the user message immediately (before streaming starts) and emits `message-created`; auto-titles new threads from the first message (truncated to 48 chars); persists the assistant message with token usage once the stream completes and emits `message-created` + `thread-updated` again.

**Consumers**: `useChatStream.ts` (raw `fetch` + manual SSE parsing, not RTK Query — RTK Query doesn't model streaming bodies).

**Sequence diagram**: see [02 — Architecture, Layered Request Flow](02-architecture.md#layered-request-flow-chat-message--representative-of-the-pattern-used-by-every-route).

---

## API Dependency Matrix (which feature/component calls what)

| Route | Called by (RTK Query hook / raw fetch) | Component(s) |
|---|---|---|
| `/api/auth/register` | `useRegisterMutation` | `RegisterForm` |
| `/api/auth/login` | `useLoginMutation` | `LoginForm` |
| `/api/auth/logout` | `useLogoutMutation` | `Topbar` |
| `/api/auth/me` | `useGetMeQuery` | `Topbar`, `ChatWorkspace`, `design-system` page |
| `/api/company/config` (GET/PUT) | `useGetCompanyConfigQuery` / `useUpdateCompanyConfigMutation` | `SettingsForm` |
| `/api/documents` (GET/POST) | `useGetDocumentsQuery` / `useUploadDocumentMutation` | `DocumentsManager`, `UploadDocumentModal` |
| `/api/documents/:id` (DELETE) | `useDeleteDocumentMutation` | `DocumentsManager` |
| `/api/health` | `useGetHealthQuery` | `design-system` page |
| `/api/threads` (GET/POST) | `useGetThreadsQuery` / `useCreateThreadMutation` | `ChatWorkspace` |
| `/api/threads/:id` (GET/PATCH/DELETE) | `useGetThreadQuery` / `useUpdateThreadMutation` (unused, see above) / `useDeleteThreadMutation` | `ChatWorkspace`, `ThreadList` |
| `/api/chat` | raw `fetch` via `useChatStream` | `ChatWorkspace` |

## Related Documents

- [01 — Product Overview](01-product-overview.md)
- [02 — Architecture](02-architecture.md)
- [03 — Feature Catalog](03-features.md)
- [05 — Data Flow & Database](05-data-flow.md)