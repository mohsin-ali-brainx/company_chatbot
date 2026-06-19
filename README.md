# Company Chatbot

Multi-tenant RAG chatbot for company owners. Upload PDF/DOCX knowledge documents, configure chunking and bot persona, then chat with streaming answers grounded in your files. Each conversation thread keeps isolated context.

## Stack

- **Next.js 15** (App Router) + TypeScript
- **MongoDB** (Mongoose) for auth, documents, threads, messages
- **OpenAI** vector stores + Responses API (`file_search`)
- **LangGraph** single-agent orchestration
- **SSE** for token streaming, **Socket.IO** for multi-tab realtime sync
- **Redux Toolkit + RTK Query** on the client
- **Tailwind CSS** design system (orange accent)

## Prerequisites

- Node.js 20+
- MongoDB 7+ running locally (or a remote `MONGODB_URI`)
- OpenAI API key (optional for local dev — see below)

## Quick start

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### MongoDB (local)

```bash
brew tap mongodb/brew
brew install mongodb-community@7.0
brew services start mongodb/brew/mongodb-community@7.0
```

Restart the dev server after MongoDB comes up.

### Dev mode without OpenAI

Set `OPENAI_API_KEY=sk-test` in `.env.local` to use mock vector stores and mock chat responses. Upload and settings still work; answers are placeholder text until you add a real key.

## Environment variables

| Variable | Description |
|---|---|
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Secret for signing auth cookies (use a long random string in production) |
| `OPENAI_API_KEY` | OpenAI API key, or `sk-test` for dev mocks |
| `VECTOR_BACKEND` | Vector backend label (`openai` or `memory`) |
| `PORT` | HTTP port (default `3000`) |
| `HOSTNAME` | Bind hostname (default `localhost`) |
| `NODE_ENV` | `development` or `production` |

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Custom Node server (Next.js + Socket.IO) with hot reload |
| `npm run build` | Production Next.js build |
| `npm run start` | Run production server (`server.ts`) |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |

## Production deploy

This app uses a **custom Node server** (`server.ts`) so Socket.IO and Next.js share one process. Deploy to any Node host or container — not Vercel serverless without changes.

```bash
npm run build
npm run start
```

**Checklist**

1. Set strong `JWT_SECRET` and real `OPENAI_API_KEY`
2. Point `MONGODB_URI` at your production database
3. Set `NODE_ENV=production`
4. Configure `HOSTNAME` / reverse proxy for your domain
5. Ensure WebSocket upgrades reach the same Node process (`/socket.io`)

**Vercel note:** Serverless hosting cannot run the bundled Socket.IO server. For Vercel-only deploys, swap realtime to Ably/Pusher and use API routes without the custom server.

## Features

- **Auth** — Register, login, JWT in HTTP-only cookies, route middleware
- **Documents** — PDF/DOC/DOCX upload, company-scoped vector ingest, status polling
- **Settings** — Profile, dynamic chunking (auto/static), bot persona (model, temperature, system prompt)
- **Chat** — Thread list, per-thread isolation, SSE streaming, token usage display
- **Realtime** — Multi-tab thread/message sync, typing indicator, session presence
- **Guards** — Message length limits, chat rate limiting (30/min per company), `companyId` scoping on all queries

## Test flow

1. Register a company account → redirected to `/chat`
2. Upload a PDF on `/documents` → wait for **Ready** status
3. Tune chunking and bot settings on `/settings`
4. Start a new chat → ask a question → watch streamed response
5. Open a second browser tab on `/chat` → verify thread list sync and presence count

## Health check

`GET /api/health` returns database and vector backend status.
