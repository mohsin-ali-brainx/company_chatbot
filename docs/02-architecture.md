# 02 — Architecture

> Confidence: **High** unless noted. Sources: [`server.ts`](../server.ts), [`src/middleware.ts`](../src/middleware.ts), [`src/lib/`](../src/lib), [`src/store/`](../src/store), [`package.json`](../package.json).

## Tech Stack

| Layer | Technology | Version | Notes |
|---|---|---|---|
| Framework | Next.js (App Router) | ^15.3.3 | Custom server, not `next start` directly |
| Language | TypeScript | ^5.8.3 | |
| UI | React | ^19.1.0 | |
| Runtime server | Node.js + `tsx` | — | `server.ts` wraps Next.js + Socket.IO in one HTTP server |
| Client state | Redux Toolkit + RTK Query | ^2.8.2 | Sole state layer — no hand-written slices, RTK Query only |
| Realtime | Socket.IO (server + client) | ^4.8.1 | Presence, typing, thread/message change notifications |
| Database | MongoDB via Mongoose | ^8.15.1 | Global-cached connection for hot-reload/serverless safety |
| LLM / RAG | OpenAI SDK (Responses API, Vector Stores, Files) | ^4.104.0 | `file_search` tool does retrieval; no custom embeddings code |
| Orchestration scaffold | LangGraph + `@langchain/openai` | ^0.2.74 / ^0.5.10 | Single-node passthrough graph today (see §RAG Pipeline) |
| Auth | `jsonwebtoken` + `bcryptjs` | ^9.0.2 / ^3.0.2 | JWT in httpOnly cookie, bcrypt password hashing (12 rounds) |
| Validation | Zod | ^3.25.51 | All request bodies validated |
| Styling | Tailwind CSS | ^3.4.17 | Custom hand-rolled component library, not shadcn/ui |

## Architecture Pattern

This is **not** a classical mobile-style layered architecture (no ViewModel/UseCase/Repository trio, no Clean Architecture module boundaries). It's a standard **Next.js full-stack monolith** with these characteristics:

- **Presentation**: React Server/Client Components under `src/app/` (pages) + `src/components/` (feature UI), composed with a shared `src/components/ui/` primitive library.
- **Client state / data-fetching layer**: **RTK Query as a de facto "repository" layer** — every server interaction (except SSE chat streaming and Socket.IO) goes through a typed RTK Query endpoint (`src/store/api/*Api.ts`), which gives caching, tag-based invalidation, and loading/error states for free. There is no separate service/repository abstraction beyond this.
- **Route Handlers as the "controller" layer**: `src/app/api/**/route.ts` files are thin-ish controllers: auth check → Zod validation → Mongoose model call(s) → response envelope. Business logic that's reused (chunking strategy, chat streaming, auth helpers) is factored into `src/lib/*`.
- **Domain/business logic**: lives in `src/lib/{auth,chat,documents,validation}/` — plain functions, not classes; no dependency injection container.
- **Data layer**: Mongoose models in `src/models/` talk directly to MongoDB; OpenAI SDK calls (`src/lib/openai.ts`, `vector-store.ts`) are the "external system" data layer for RAG.

**Why this architecture?** For an MVP-stage product with one primary developer/team, colocating routes + lib functions in a single Next.js app minimizes ceremony (no separate backend repo/deploy) while Zod + Mongoose schemas still give reasonably strong typing and validation at the boundaries. RTK Query removes the need for hand-written client state management.

**Pros**: Fast to iterate, single deploy artifact, strong typing end-to-end (Zod-inferred types flow into `src/types/index.ts` and RTK Query hooks), realtime (Socket.IO) and streaming (SSE) both integrated in the same process.

**Cons / Risks**:
- No service/repository abstraction means business logic (e.g., `companyResourceFilter`, rate limiting) must be manually re-applied in every route — easy to forget on a new route (one place this already slipped: Socket.IO has zero auth, see §Realtime below).
- In-memory rate limiting (`src/lib/rate-limit.ts`) and the Socket.IO presence map do not work correctly if the app is horizontally scaled to multiple Node processes — no shared state (Redis, etc.) backs either.
- Custom `server.ts` prevents deployment to serverless platforms (Vercel) without re-architecting realtime (README already calls this out).
- LangGraph is included as a dependency but not yet used for real multi-step orchestration — added complexity/surface with no current payoff.

**Scalability considerations**: Horizontal scaling of the Node process is blocked today by (a) in-memory rate limiter, (b) in-memory Socket.IO presence counting (each instance would report its own subset of connected sockets unless a Socket.IO Redis adapter is added). MongoDB and OpenAI's Vector Store both scale independently of the app tier.

## System Architecture Diagram

```mermaid
flowchart TB
    subgraph Client["Browser (React 19 + Redux/RTK Query)"]
        Pages["Pages: /login /register /chat /documents /settings"]
        UI["src/components/ui (Button, Modal, Table, Toast, ...)"]
        Hooks["useChatStream (SSE) / useCompanyRealtime (Socket.IO)"]
        RTKQ["RTK Query API slices (authApi, documentsApi, companyApi, threadsApi)"]
        Pages --> UI
        Pages --> Hooks
        Pages --> RTKQ
    end

    subgraph Server["server.ts — single Node process"]
        NextHandler["Next.js request handler (App Router + Route Handlers)"]
        Middleware["src/middleware.ts (page-route auth gate, cookie presence only)"]
        SocketIO["Socket.IO server (path /socket.io)"]
        Middleware --> NextHandler
    end

    subgraph Lib["src/lib — business logic"]
        Auth["auth/* (JWT, bcrypt, session, scope)"]
        ChatLib["chat/* (stream.ts, graph.ts, sse.ts)"]
        DocsLib["documents/* (validation, ingest, serialize)"]
        Validation["validation/* (Zod schemas)"]
        RateLimit["rate-limit.ts (in-memory)"]
    end

    subgraph Data["Data & External Systems"]
        Mongo[("MongoDB\nUser / Company / Thread / Message / KnowledgeDocument")]
        OpenAI["OpenAI API\nResponses (file_search) / Vector Stores / Files"]
    end

    RTKQ -- "fetch, credentials:include" --> NextHandler
    Hooks -- "POST /api/chat (SSE)" --> NextHandler
    Hooks -- "socket.io-client" --> SocketIO

    NextHandler --> Auth
    NextHandler --> ChatLib
    NextHandler --> DocsLib
    NextHandler --> Validation
    NextHandler --> RateLimit

    Auth --> Mongo
    ChatLib --> Mongo
    ChatLib --> OpenAI
    DocsLib --> Mongo
    DocsLib --> OpenAI

    NextHandler -. "emitThreadCreated/Updated/Deleted, emitMessageCreated (global.io)" .-> SocketIO
    SocketIO -- "presence-update, typing-*, thread-*, message-created" --> Hooks
```

## Layered Request Flow (Chat message — representative of the pattern used by every route)

```mermaid
sequenceDiagram
    participant UI as ChatWorkspace.tsx
    participant Hook as useChatStream.ts
    participant Route as POST /api/chat (route.ts)
    participant AuthLib as auth/api.ts
    participant RateLimit as rate-limit.ts
    participant Mongo as Mongoose Models
    participant Graph as chat/graph.ts
    participant Stream as chat/stream.ts
    participant OpenAI as OpenAI Responses API
    participant Socket as socket/emit.ts

    UI->>Hook: sendMessage(threadId, message)
    Hook->>Route: fetch POST /api/chat (SSE, credentials include)
    Route->>AuthLib: requireApiAuth()
    AuthLib-->>Route: session {userId, companyId}
    Route->>RateLimit: checkRateLimit(chat:companyId, 30/60s)
    RateLimit-->>Route: allowed
    Route->>Mongo: Company.findById, Thread.findOne (companyResourceFilter)
    Route->>Mongo: Message.create(role:user)
    Route->>Socket: emitMessageCreated (user msg)
    Route->>Mongo: Message.find(last 50) as history
    Route->>Graph: streamChatGraph({systemPrompt, model, temperature, vectorStoreId, messages})
    Graph->>Stream: runKnowledgeAgentStream(config)
    Stream->>OpenAI: responses.create({tools:[file_search], stream:true})
    OpenAI-->>Stream: output_text.delta chunks
    Stream-->>Graph: {type:'token', content}
    Graph-->>Route: token chunks
    Route-->>Hook: SSE data: {type:'token', content}
    Hook-->>UI: onToken(content) → append to streamingContent
    OpenAI-->>Stream: response.completed (usage)
    Stream-->>Route: {type:'usage', usage}
    Route->>Mongo: Message.create(role:assistant, usage)
    Route->>Socket: emitMessageCreated + emitThreadUpdated
    Route-->>Hook: SSE data: {type:'done', messageId, usage}
    Hook-->>UI: onDone({messageId, usage})
```

## Module Map

```mermaid
flowchart LR
    subgraph app["src/app — routes"]
        auth_pages["(auth)/login,register,forgot-password"]
        dash_pages["(dashboard)/chat,documents,settings"]
        api_routes["api/** route.ts handlers"]
        ds["design-system (live component showcase)"]
    end

    subgraph components["src/components — feature UI"]
        c_auth["auth/"]
        c_chat["chat/"]
        c_docs["documents/"]
        c_settings["settings/"]
        c_layout["layout/ (AppShell, Sidebar, Topbar)"]
        c_ui["ui/ (shared primitives)"]
        c_providers["providers/ (StoreProvider)"]
    end

    subgraph store["src/store — RTK Query"]
        s_base["api/baseApi.ts"]
        s_auth["api/authApi.ts"]
        s_docs["api/documentsApi.ts"]
        s_company["api/companyApi.ts"]
        s_threads["api/threadsApi.ts"]
    end

    subgraph lib["src/lib — domain logic"]
        l_auth["auth/ (jwt, session, password, scope, serialize)"]
        l_chat["chat/ (stream, graph, sse, types)"]
        l_docs["documents/ (validation, ingest, serialize)"]
        l_val["validation/ (Zod: auth, chat, company)"]
        l_socket["socket/ (emit.ts) + socket-server.ts"]
        l_openai["openai.ts, openai-config.ts, vector-store.ts"]
        l_shared["db.ts, api-response.ts, rate-limit.ts, constants.ts, utils.ts"]
    end

    subgraph models["src/models — Mongoose"]
        m_user["User"]
        m_company["Company"]
        m_thread["Thread"]
        m_message["Message"]
        m_doc["Document (KnowledgeDocument)"]
    end

    hooks["src/hooks — useChatStream, useCompanyRealtime"]

    dash_pages --> c_chat & c_docs & c_settings & c_layout
    auth_pages --> c_auth
    c_auth --> s_auth
    c_docs --> s_docs
    c_settings --> s_company
    c_chat --> s_threads & hooks
    hooks --> api_routes
    api_routes --> l_auth & l_chat & l_docs & l_val & l_socket & l_openai & l_shared
    l_auth --> m_user & m_company
    l_chat --> m_thread & m_message & l_openai
    l_docs --> m_doc & l_openai
    s_auth & s_docs & s_company & s_threads --> s_base
    s_base --> api_routes
```

There are no "shared modules" in the KMP sense (no cross-platform code — this is a single web deployment target). The closest analogues:
- **Shared/core**: `src/lib/api-response.ts`, `src/lib/utils.ts`, `src/lib/constants.ts`, `src/types/`, `src/components/ui/` — used by every feature.
- **Feature modules**: `chat`, `documents`, `settings`, `auth` — each has a components folder + (for chat/documents) a dedicated `src/lib/<feature>/` business-logic folder + a dedicated RTK Query API slice.
- **Infrastructure**: `server.ts`, `src/lib/socket*`, `src/lib/db.ts`, `src/middleware.ts`.

## RAG Pipeline (Retrieval-Augmented Generation)

Confidence: **High** — no custom embedding/vector-similarity code exists anywhere in the repo; retrieval is fully delegated to OpenAI.

```mermaid
flowchart TB
    subgraph Ingestion["Ingestion time"]
        Upload["POST /api/documents (multipart file)"]
        Validate["validateDocumentFile: ext/mime/size (<=20MB, pdf/doc/docx)"]
        MongoPending["KnowledgeDocument created, status=pending"]
        OAIFile["openai.files.create(purpose:'assistants')"]
        OAIAttach["openai.vectorStores.files.create(vectorStoreId, {chunking_strategy})"]
        Poll["poll vectorStores.files.retrieve up to 30x2s"]
        MongoDone["KnowledgeDocument updated: status=ready|failed"]
        Upload --> Validate --> MongoPending --> OAIFile --> OAIAttach --> Poll --> MongoDone
    end

    subgraph QueryTime["Query time (per chat message)"]
        ChatReq["POST /api/chat"]
        History["Load Company.botConfig + last 50 Messages"]
        Responses["openai.responses.create({model, instructions:systemPrompt, tools:[{type:'file_search', vector_store_ids:[company.openaiVectorStoreId]}], stream:true})"]
        Retrieval["OpenAI internally: embed query -> similarity search in company's Vector Store -> retrieve chunks"]
        Generate["OpenAI generates grounded answer, streamed as output_text.delta"]
        ChatReq --> History --> Responses --> Retrieval --> Generate
    end

    MongoDone -.->|company.openaiVectorStoreId links both flows| Responses
```

Key facts:
- **Chunking** happens inside OpenAI's Vector Store Files API, configured per-company via `Company.chunkingConfig` (`strategy: 'auto'|'static'`, `maxChunkSizeTokens` 100–4096, `chunkOverlapTokens`) — [`src/lib/documents/ingest.ts`](../src/lib/documents/ingest.ts), [`src/models/Company.ts`](../src/models/Company.ts).
- **Embedding model** is not named anywhere in the codebase — OpenAI manages it internally for Vector Stores/`file_search`.
- **No local vector index** — `VECTOR_BACKEND` env var exists (`src/lib/openai.ts:getVectorBackend()`) but is not branched on anywhere; it's effectively informational/reserved for a future backend swap.
- **Dev-mode mocking**: `isDevOpenAIKey()` (true when `OPENAI_API_KEY` is unset or `sk-test*`) short-circuits both vector store creation (`dev-vs-<uuid>`) and document ingestion (`dev-file-<uuid>`, immediately `ready`) and chat streaming (canned word-by-word mock response) — [`src/lib/openai-config.ts`](../src/lib/openai-config.ts), [`src/lib/chat/stream.ts`](../src/lib/chat/stream.ts).
- **LangGraph** (`src/lib/chat/graph.ts`) wraps `runKnowledgeAgentStream` in a `StateGraph` with a single node (`START → agent → END`) — architecturally scaffolded for future multi-step agent behavior (e.g., tool-calling beyond `file_search`, multi-turn planning) but today it's a pure passthrough with no added logic. Confidence: **High**.

## Realtime (Socket.IO) Architecture

```mermaid
flowchart LR
    subgraph Browser1["Tab A"]
        H1["useCompanyRealtime"]
    end
    subgraph Browser2["Tab B (same company)"]
        H2["useCompanyRealtime"]
    end

    subgraph ServerProcess["server.ts — one Socket.IO Server instance"]
        Room["room: company-{companyId}"]
    end

    H1 -- "join-company(companyId)" --> Room
    H2 -- "join-company(companyId)" --> Room
    H1 -- "typing-start/stop {threadId,companyId}" --> Room
    Room -- "typing-start/stop {threadId}" --> H2
    Room -- "presence-update {onlineCount}" --> H1 & H2

    APIRoutes["API routes (threads, chat)"] -- "global.io emit via src/lib/socket/emit.ts" --> Room
    Room -- "thread-created/updated/deleted, message-created" --> H1 & H2
```

Events are fully typed in [`src/types/socket.ts`](../src/types/socket.ts) (single source of truth shared by server, emit helpers, and the client hook):

| Direction | Event | Payload | Purpose |
|---|---|---|---|
| Client → Server | `join-company` | `companyId` | Join the company's room on connect |
| Client → Server | `typing-start` / `typing-stop` | `{threadId, companyId}` | Relay typing state to other tabs |
| Server → Client | `presence-update` | `{onlineCount}` | Live count of connected sockets in the company room |
| Server → Client | `typing-start` / `typing-stop` | `{threadId}` | Show/hide "typing in another tab" |
| Server → Client | `thread-created` / `thread-updated` / `thread-deleted` | `{threadId}` (implied) | Multi-tab thread-list sync |
| Server → Client | `message-created` | `{threadId, messageId}` (implied) | Multi-tab message sync (skipped for the active thread while it's mid-stream, to avoid clobbering the live SSE render) |

**Known architectural gap**: the Socket.IO `connection` handler performs **no authentication** — any connected client can call `join-company` with an arbitrary `companyId` string and receive that company's presence/typing/thread/message-created events. No message *content* is ever sent over the socket, but metadata (thread titles change, message counts, presence) leaks cross-tenant. Confidence: **High** — verified directly in `server.ts`.

## Related Documents

- [01 — Product Overview](01-product-overview.md)
- [03 — Feature Catalog](03-features.md)
- [04 — API Catalog](04-api-catalog.md)
- [05 — Data Flow & Database](05-data-flow.md)