# 01 — Product Overview

> Confidence: **High** unless noted. Sources: [`README.md`](../README.md), [`src/models/Company.ts`](../src/models/Company.ts), [`src/app/api/auth/register/route.ts`](../src/app/api/auth/register/route.ts), [`src/lib/chat/stream.ts`](../src/lib/chat/stream.ts).

## Executive Summary

**Company Chatbot** is a multi-tenant, self-hostable SaaS product that lets a company turn its own documents into a grounded, streaming AI chat assistant. A company owner registers an account, uploads PDF/DOC/DOCX knowledge files, tunes how those files are chunked and how the bot behaves (system prompt, model, temperature), and then chats with an assistant that answers strictly from that company's uploaded knowledge base via OpenAI's Vector Store + `file_search` retrieval tool.

The product is deliberately narrow in scope today: **one user per company**, no team invites, no roles/permissions, no billing. It reads as an early-stage / MVP-phase product (the design-system page is explicitly labeled "Phase 0 Foundation" in `src/app/design-system/page.tsx`), built to validate the core register → upload → configure → chat loop before expanding into multi-user or multi-tenant-admin territory.

## Business Understanding

### What problem does this app solve?

Companies accumulate internal knowledge (policies, product docs, FAQs, manuals) that's hard to search and expensive to have support staff repeat manually. This product lets a company stand up a private, branded, RAG-grounded chatbot over its own documents in minutes, without building any ML infrastructure — OpenAI's Vector Store and Responses API absorb all the embedding/retrieval complexity (see [`02-architecture.md`](02-architecture.md) §RAG Pipeline).

### Who are the users?

Confidence: **High**, derived directly from the data model — `User.companyId` is a required, indexed one-to-one-in-practice relation to `Company`, and there is no `role` field anywhere.

- **Today**: exactly one authenticated user per company — the person who registered the account. That person is simultaneously the account owner, the knowledge-base curator, and the chat end-user. There is no distinction in the code between "admin" and "employee" — everyone who can log in can do everything (upload documents, edit bot config, chat).
- **Implied future users** (not yet built, inferred from product shape): end-customers or employees of the company who would chat with the bot without needing to see /settings or /documents — the current single-role model is a strong signal this is a stepping stone toward that.

### What industry does it belong to?

Horizontal B2B SaaS / Developer tooling — an "AI knowledge base chatbot" building block, applicable to any industry that has documents and wants a Q&A assistant over them (support, HR, internal ops, product documentation). Nothing in the code is vertical-specific (no industry-specific fields, templates, or compliance logic).

### What business value does it provide?

- Turns static documents into an interactive, always-available answer source.
- Removes the ML/infrastructure burden from the company (no embeddings pipeline, no vector DB to run) by delegating to OpenAI's managed Vector Store.
- Per-company data isolation (every query is scoped by `companyId`) makes it viable as a multi-tenant SaaS rather than a single-customer tool.
- Configurable chunking and bot persona per company gives customers some control over answer quality/tone without needing engineering support.

### What workflows are supported?

1. **Company onboarding**: register → auto-provisioned OpenAI vector store → land in chat.
2. **Knowledge ingestion**: upload → server validates → uploads to OpenAI → attaches to company vector store → polls for completion → UI reflects Ready/Processing/Failed.
3. **Bot tuning**: adjust chunking strategy (auto vs. static token sizes/overlap) and bot persona (system prompt, model choice, temperature).
4. **Conversational Q&A**: create/select a thread → send a message → receive a token-streamed, RAG-grounded answer → thread history persists.
5. **Multi-tab session awareness**: presence count and typing indicators sync across browser tabs of the same company via Socket.IO (not across companies).

### What user personas exist?

Confidence: **Medium** — the code supports exactly one technical role; the personas below describe *intent*, inferred from UI copy and feature shape, not distinct accounts.

| Persona | Goal | Where they operate today |
|---|---|---|
| **Company Owner / Admin** | Stand up the assistant, curate the knowledge base, tune bot behavior | `/documents`, `/settings` |
| **Knowledge Consumer** (same login today) | Ask questions and get grounded answers quickly | `/chat` |

### What are the core user goals?

- Get a working knowledge chatbot running with minimal setup (register → upload → chat, no infra).
- Trust that answers are grounded in the company's own documents, not hallucinated (system prompt explicitly instructs the model to say "I don't know" when the knowledge base lacks an answer — [`src/models/Company.ts`](../src/models/Company.ts)).
- Keep conversations organized into separate threads with preserved history and token-usage visibility.
- See real-time feedback both on document processing (polling) and on collaborative presence (Socket.IO), even though today "collaborative" only means multiple tabs of the same single-user account.

## User Journey Overview

```mermaid
journey
    title Company Owner: from signup to first grounded answer
    section Onboarding
      Visit site, land on /login: 3: Owner
      Register company account: 5: Owner
      Vector store auto-provisioned: 5: System
      Redirected to /chat: 5: Owner
    section Knowledge setup
      Go to /documents: 4: Owner
      Upload PDF/DOCX: 4: Owner
      Wait for "Ready" status (polling): 3: Owner
    section Tuning
      Go to /settings: 4: Owner
      Adjust chunking + bot persona: 4: Owner
    section Conversing
      Return to /chat, create thread: 5: Owner
      Ask a question: 5: Owner
      Watch streamed grounded answer: 5: Owner
      Open second tab, see presence/typing sync: 4: Owner
```

## Full User Journey Map (all entry points)

```mermaid
flowchart TD
    Start["/ (root)"] -->|has auth cookie| Chat[/chat/]
    Start -->|no auth cookie| Login[/login/]
    Login -->|new user| Register[/register/]
    Login -->|forgot password *stub only*| Forgot[/forgot-password/]
    Register -->|201 + cookie set| Chat
    Login -->|200 + cookie set| Chat
    Chat --> Documents[/documents/]
    Chat --> Settings[/settings/]
    Documents --> Chat
    Settings --> Chat
    Chat -->|logout| Login
    Documents -.->|nav| DesignSystem[/design-system - dev showcase/]
```

> Note: `/forgot-password` renders a form but has **no backend route** — submitting it only shows a local "coming in a later phase" toast ([`src/components/auth/ForgotPasswordForm.tsx`](../src/components/auth/ForgotPasswordForm.tsx)). Confidence: **High** — confirmed no `src/app/api/auth/forgot-password` route exists.

## Product Maturity Signals (for new-engineer context)

These are honest signals about where the product stands, so a new contributor calibrates expectations correctly:

- **Single-user-per-company** — no invite flow, no team management, no roles. (`src/models/User.ts`)
- **No billing/plans** — nothing in the schema or routes references subscriptions, plans, or payments.
- **No password reset** — UI stub only, no email sending, no backend route.
- **LangGraph is scaffolded but not doing real orchestration yet** — `src/lib/chat/graph.ts` is a single-node passthrough graph; it's a placeholder for future multi-step agent logic. Confidence: **High**, directly from `graph.ts`.
- **Dev-mode mocking built-in** — setting `OPENAI_API_KEY=sk-test` fully mocks vector store creation and chat streaming (`src/lib/openai-config.ts`), enabling local development and demos without spending on OpenAI.
- **Not deployable on Vercel serverless as-is** — the custom `server.ts` (Socket.IO + Next.js sharing one HTTP server) requires a long-running Node process (documented explicitly in the README's production section).

## Related Documents

- [02 — Architecture](02-architecture.md)
- [03 — Feature Catalog](03-features.md)
- [04 — API Catalog](04-api-catalog.md)
- [05 — Data Flow & Database](05-data-flow.md)