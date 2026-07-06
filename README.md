# company-chatbot-ai

Workspace for the **Company Chatbot** platform after splitting the original
Next.js monolith (`company_chatbot`) into two independent apps:

```
company-chatbot-ai/
├── company-chatbot-backend/    NestJS API — REST + SSE + Socket.IO + widget host
├── company-chatbot-frontend/   Vite + React SPA (dashboard) + embeddable widget bundle
├── MIGRATION-PLAN.md           The approved phased migration plan
├── MIGRATION-CONTEXT.md        What was built, decisions, verification, remaining work
├── GIT-WORKFLOW.md             Git command reference (branches, PRs, conflicts, undo)
└── CODE-IMPROVEMENTS.md        Best-practices audit + prioritized fixes for both apps
```

The two apps are **independent** (own `package.json`, own deploy). This parent
folder is organizational only — there is no root workspace/monorepo tooling.

## How they fit together

- The **frontend** SPA calls the **backend** over CORS using a **Bearer JWT**
  (stored in `localStorage`), and connects to the backend's **Socket.IO** for realtime.
- The **backend** also hosts the embeddable website widget: it serves `/widget.js`
  (loader) and `/embed/:key` (iframe shell), and serves the frontend's built widget
  bundle from `/widget-assets`.

```
 Customer site         Browser (dashboard)          Backend (NestJS, :4000)
 ┌───────────┐         ┌──────────────────┐         ┌────────────────────────┐
 │ <script    │  GET    │ Vite SPA (:5173) │  Bearer │ /api/*  REST + SSE      │
 │  widget.js>│───────► │  RTK Query ──────┼────────►│ /socket.io  realtime    │
 └─────┬─────┘         └──────────────────┘         │ /widget.js  loader      │
       │ iframe src=/embed/:key ───────────────────►│ /embed/:key shell       │
       │                                            │ /widget-assets/*  bundle │
       └────────────────────────────────────────── └────────────────────────┘
                                                        │
                                                     MongoDB + OpenAI
```

## Quick start (both apps, local dev)

Prerequisites: Node 20+, a running MongoDB on `localhost:27017`. No OpenAI key is
required — the backend runs in a mocked "dev mode" without one.

```bash
# 1. Backend  (terminal A)
cd company-chatbot-backend
npm install
cp .env.example .env
npm run start:dev            # http://localhost:4000

# 2. Frontend (terminal B)
cd company-chatbot-frontend
npm install
cp .env.example .env
npm run dev                  # http://localhost:5173
```

Open http://localhost:5173, register a company, and you're in. Each app's own
`README.md` has detailed **Run & test** instructions (curl smoke tests for the
backend, browser walkthrough + widget test for the frontend).

## Documents

- **[MIGRATION-PLAN.md](./MIGRATION-PLAN.md)** — the phased plan that was approved and executed.
- **[MIGRATION-CONTEXT.md](./MIGRATION-CONTEXT.md)** — handoff: architecture decisions, what
  each phase delivered, how it was verified, known limitations, and remaining cutover steps.
- **[GIT-WORKFLOW.md](./GIT-WORKFLOW.md)** — git cheat-sheet: first-time setup, branching,
  keeping branches current, merging/PRs, resolving merge conflicts, stashing, and undoing.
- **[CODE-IMPROVEMENTS.md](./CODE-IMPROVEMENTS.md)** — best-practices audit of both apps:
  prioritized (High/Medium/Low) findings with file references and a recommended order of work.