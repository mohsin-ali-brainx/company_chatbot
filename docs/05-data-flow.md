# 05 — Data Flow & Database

> Confidence: **High** unless noted. Sources: [`src/models/`](../src/models/), [`src/lib/db.ts`](../src/lib/db.ts), [`src/store/`](../src/store/).

## Entity-Relationship Diagram

```mermaid
erDiagram
    COMPANY ||--o{ USER : "has (1:1 in practice today)"
    COMPANY ||--o{ THREAD : "has many"
    COMPANY ||--o{ MESSAGE : "has many"
    COMPANY ||--o{ KNOWLEDGEDOCUMENT : "has many"
    THREAD ||--o{ MESSAGE : "has many"

    COMPANY {
        ObjectId _id
        string name
        string openaiVectorStoreId
        object chunkingConfig "strategy, maxChunkSizeTokens, chunkOverlapTokens"
        object botConfig "systemPrompt, model, temperature"
        date createdAt
        date updatedAt
    }
    USER {
        ObjectId _id
        ObjectId companyId FK
        string email "unique, lowercase"
        string passwordHash
        date createdAt
        date updatedAt
    }
    THREAD {
        ObjectId _id
        ObjectId companyId FK
        string title "default 'New chat'"
        date createdAt
        date updatedAt
    }
    MESSAGE {
        ObjectId _id
        ObjectId companyId FK
        ObjectId threadId FK
        string role "user | assistant"
        string content
        number promptTokens
        number completionTokens
        date createdAt
        date updatedAt
    }
    KNOWLEDGEDOCUMENT {
        ObjectId _id
        ObjectId companyId FK
        string filename
        string mimeType
        string openaiFileId "OpenAI file_... id, '' until ingested"
        number sizeBytes
        string status "pending | ready | failed"
        string errorMessage
        date createdAt
        date updatedAt
    }
```

**Indexes** (confirmed in schema definitions):
- `User.email` — unique.
- `User.companyId`, `Thread.companyId`, `Message.companyId`, `KnowledgeDocument.companyId` — single-field, tenant-scoping lookups.
- `Message.threadId` — single-field.
- `Message` compound: `{ threadId: 1, createdAt: 1 }` — optimizes ordered per-thread history reads.
- `KnowledgeDocument.status` — single-field (supports the `pending`-filtering polling pattern).

**No Type Converters / DAOs**: this is Mongoose, not Room/SQLDelight — schemas are plain JS objects with Mongoose validators; there's no separate DAO layer, the model itself (`UserModel.find(...)`, etc.) is called directly from route handlers.

**Data lifecycle notes**:
- Deleting a `Thread` cascades to delete all its `Message`s (`DELETE /api/threads/:id` explicitly runs `Message.deleteMany` before removing the thread) — this is application-level cascade, not a Mongo-native constraint.
- Deleting a `KnowledgeDocument` best-effort deletes the corresponding OpenAI file + vector-store attachment first, then the Mongo row — if the OpenAI call fails, the Mongo row is still deleted (no compensating retry).
- No soft-delete anywhere — all deletes are hard deletes.
- No TTL/expiry on any collection.

## Database Connection Pattern

[`src/lib/db.ts`](../src/lib/db.ts) uses a `global.mongooseCache = { conn, promise }` singleton to survive Next.js hot-reload (dev) and serverless cold-start reuse (prod): `connectDB()` returns the cached connection if present, otherwise creates and caches a single in-flight connection promise so concurrent callers share one connection attempt (`bufferCommands: false`, `serverSelectionTimeoutMS: 5000`). On failure, the cache is cleared and the client disconnects, so the next call retries cleanly. `isDatabaseConnectionError()` / `getDatabaseErrorMessage()` let routes distinguish "Mongo is unreachable" (→ `503`) from application errors (→ `500`/`4xx`).

## State Management Architecture

```mermaid
flowchart TB
    subgraph ServerState["Server-owned state (source of truth)"]
        Mongo[("MongoDB")]
        OpenAIState["OpenAI Vector Store (per-company knowledge)"]
    end

    subgraph ClientCache["RTK Query cache (src/store/api/*)"]
        AuthCache["authApi: User/Company tags"]
        DocsCache["documentsApi: Document tags (+LIST)"]
        CompanyCache["companyApi: Company tag"]
        ThreadsCache["threadsApi: Thread/Message tags (+LIST)"]
    end

    subgraph EphemeralState["Component-local / hook state (not in Redux)"]
        ChatLocal["ChatWorkspace: activeThreadId, localMessages, streamingContent, error"]
        StreamState["useChatStream: isStreaming, AbortController"]
        RealtimeState["useCompanyRealtime: onlineCount, remoteTypingThreadId"]
        FormState["SettingsForm / auth forms: controlled input useState"]
    end

    Mongo -- "REST responses" --> ClientCache
    OpenAIState -.-> Mongo
    ClientCache -- "hooks: useGetXQuery/useXMutation" --> Pages["Pages / Components"]
    EphemeralState --> Pages
    Pages -- "mutations invalidate tags" --> ClientCache
    Pages -- "SSE tokens" --> StreamState
    Pages -- "socket events" --> RealtimeState
```

**Source of truth**: MongoDB is authoritative for all persisted domain data. RTK Query is a *cache*, not a source of truth — it's invalidated/refetched via tags on every mutation, and also nudged by Socket.IO events (e.g., a `thread-created` event from another tab triggers a manual `refetch()`/cache update, not an automatic RTK Query tag invalidation, since the change originated outside RTK Query's own mutation lifecycle).

**State ownership**:
- **Redux (RTK Query)** owns: everything fetched via `GET`/mutated via `POST/PUT/PATCH/DELETE` REST calls — auth session, company config, documents, threads, thread messages (initial load).
- **Component-local state** owns: in-flight streaming content (`streamingContent`), optimistic messages before server confirmation, form field drafts, Socket.IO-derived ephemeral state (presence/typing) — none of this needs to be globally shared or cached across route changes, so it correctly stays out of Redux.
- **No global "current user" slice** — every component that needs the current user calls `useGetMeQuery()` again; RTK Query deduplicates identical concurrent queries, so this has no real network cost, just a design choice to avoid a redundant slice.

**Side effects / event handling**: RTK Query's `setupListeners` enables refetch-on-window-focus and refetch-on-reconnect automatically. Socket.IO events are handled imperatively inside `useCompanyRealtime`'s callback props (`onThreadsChange`, `onThreadMessagesChange`, `onThreadDeleted`), which `ChatWorkspace` wires to manually trigger RTK Query `refetch()` calls — this is a hand-rolled event→refetch bridge, not an automatic cache-tag mechanism.

**Lifecycle considerations**: `useCompanyRealtime` opens a socket per mount (keyed by `companyId`) and tears it down (disconnect + emit `typing-stop`) on unmount or `companyId` change — no socket is kept alive across page navigations away from `/chat`.

## End-to-End Data Flow: Chat Message (UI → DB → OpenAI → UI)

```mermaid
flowchart LR
    A["ChatComposer: user types + hits Enter"] --> B["ChatWorkspace: optimistic user bubble in localMessages"]
    B --> C["useChatStream.sendMessage()"]
    C --> D["POST /api/chat (fetch, SSE)"]
    D --> E["requireApiAuth + checkRateLimit"]
    E --> F["Mongo: Message.create(role=user)"]
    F --> G["socket/emit.ts: emitMessageCreated"]
    G --> H["Mongo: load last 50 Messages as history"]
    H --> I["chat/graph.ts -> chat/stream.ts"]
    I --> J["OpenAI responses.create(file_search on company.openaiVectorStoreId, stream=true)"]
    J --> K["SSE: data: {type:'token'} per delta"]
    K --> L["useChatStream: onToken -> ChatWorkspace.streamingContent"]
    L --> M["MessageList: renders live streaming bubble"]
    J --> N["OpenAI response.completed (usage)"]
    N --> O["Mongo: Message.create(role=assistant, usage)"]
    O --> P["socket/emit.ts: emitMessageCreated + emitThreadUpdated"]
    P --> Q["SSE: data: {type:'done', messageId, usage}"]
    Q --> R["useChatStream: onDone -> finalize assistant bubble"]
    G -.->|"other tabs, same company"| S["useCompanyRealtime: message-created event"]
    P -.-> S
    S --> T["ThreadList/ChatWorkspace in other tabs: refetch threads/messages"]
```

## End-to-End Data Flow: Document Upload (UI → OpenAI → DB → UI)

```mermaid
flowchart LR
    A["UploadDocumentModal: pick file"] --> B["Client validateDocumentFile (type/size)"]
    B --> C["POST /api/documents (multipart)"]
    C --> D["requireApiAuth"]
    D --> E["Server validateDocumentFile"]
    E --> F["Mongo: KnowledgeDocument.create(status=pending)"]
    F --> G["openai.files.create(purpose=assistants)"]
    G --> H["openai.vectorStores.files.create(chunking_strategy)"]
    H --> I["poll vectorStores.files.retrieve up to 30x2s"]
    I --> J["Mongo: KnowledgeDocument updated (status=ready|failed, openaiFileId)"]
    J --> K["HTTP 201 response: {document}"]
    K --> L["DocumentsManager: RTK Query cache updated"]
    L --> M["Table row shows Ready/Failed StatusPill"]
    L -.->|"if any row still pending"| N["setInterval refetch every 3s"]
    N --> O["GET /api/documents"]
    O --> L
```

## Related Documents

- [01 — Product Overview](01-product-overview.md)
- [02 — Architecture](02-architecture.md)
- [03 — Feature Catalog](03-features.md)
- [04 — API Catalog](04-api-catalog.md)