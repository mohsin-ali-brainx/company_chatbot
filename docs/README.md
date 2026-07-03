# Company Chatbot — Knowledge Base

Reverse-engineered documentation for onboarding new engineers. Generated from the actual codebase (Next.js 15 + TypeScript + MongoDB + OpenAI), not from prior docs.

1. [Product Overview](01-product-overview.md) — what this is, who it's for, business value, personas, journeys.
2. [Architecture](02-architecture.md) — tech stack, layering, module map, RAG pipeline, realtime architecture, diagrams.
3. [Feature Catalog](03-features.md) — every feature: auth, documents, settings, chat, realtime — flows, components, edge cases.
4. [API Catalog](04-api-catalog.md) — every route, request/response shape, auth/rate-limit rules, dependency matrix.
5. [Data Flow & Database](05-data-flow.md) — ER diagram, connection pattern, state management, end-to-end flow diagrams.

## Confidence levels

Findings are marked **High** (directly verified in code), **Medium** (inferred from code structure, not exercised live), or **Low** (best guess, flagged explicitly). Where uncertain, the source file is always cited.

## Scope of this pass

This is a **condensed core** pass covering product understanding, architecture, features, APIs, and data flow. Not yet covered (available on request): deep security audit, performance review, code-quality scorecards, test-coverage analysis, and UI/UX modernization review.