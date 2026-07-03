# company-chatbot-frontend

Standalone Vite + React 19 SPA for the Company Chatbot dashboard — extracted from
the original Next.js monolith. Talks to the `company-chatbot-backend` (NestJS) backend
over CORS with a Bearer token.

## Stack

- Vite + React 19 + TypeScript
- React Router (replaces Next App Router)
- Redux Toolkit / RTK Query (reused from the monolith)
- Tailwind CSS 3, self-hosted Inter via `@fontsource` (replaces `next/font`)
- Bearer JWT auth in `localStorage` (replaces the HttpOnly cookie)

## Getting started

```bash
npm install
cp .env.example .env   # point at your backend
npm run dev            # http://localhost:5173
```

Run the NestJS backend (`company-chatbot-backend`) alongside it. `VITE_API_URL` must
match the backend origin (default `http://localhost:4000/api`), and that origin's
`SPA_ORIGIN` must be `http://localhost:5173` for CORS.

## Environment

- `VITE_API_URL` — backend API base, including `/api` (e.g. `http://localhost:4000/api`).
- `VITE_SOCKET_URL` — backend Socket.IO origin, no `/api` (e.g. `http://localhost:4000`).
  Also used as the origin in the generated widget embed snippet.

## Builds

```bash
npm run build         # dashboard SPA -> dist/
npm run build:widget  # embeddable widget bundle -> widget-dist/ (widget.js + widget.css)
npm run build:all     # both
```

`widget-dist/` is served by the NestJS backend at `/widget-assets` (see the backend's
`WIDGET_ASSETS_DIR`). The backend's `/embed/:key` shell loads `widget.js`/`widget.css`
from there and boots `WidgetChat` from an inlined `window.__WIDGET_CONFIG__`.

## Run & test

**Prerequisites**: the `company-chatbot-backend` running on `http://localhost:4000`
(its `SPA_ORIGIN` must be `http://localhost:5173`), and `.env` pointing at it.

**Scripts**

```bash
npm run dev           # dev server — http://localhost:5173
npm run build         # type-check (tsc -b) + production build -> dist/
npm run build:widget  # widget bundle -> widget-dist/
npm run preview       # serve the production dist/ locally
npm run lint          # oxlint
```

**Manual test walkthrough** (browser, both apps running):

1. Open http://localhost:5173 → redirected to `/login`.
2. **Register** a company → lands on `/chat` (token stored in `localStorage` as `cw_auth_token`).
3. **Chat**: create a thread, send a message → assistant reply streams token-by-token
   (mocked text in dev mode). Reload → thread + messages persist.
4. **Documents**: upload a PDF/DOC/DOCX → row appears (status `ready` in dev mode).
5. **Settings**: change the widget appearance → the live preview updates; copy the
   embed snippet (it points at the backend origin).
6. **Analytics**: shows widget usage rollups (zero until the widget is used).
7. **Realtime**: open `/chat` in a second tab → the online count reflects both sessions.
8. **Log out** → token cleared, redirected to `/login`.

**Test the embeddable widget locally**:

```bash
npm run build:widget          # produces widget-dist/ that the backend serves
```

Then create `test-widget.html` anywhere and open it in a browser (it is a
*different* origin than the backend, which is the point):

```html
<!doctype html><html><body>
  <h1>Host site</h1>
  <script src="http://localhost:4000/widget.js" data-embed-key="pk_YOUR_EMBED_KEY"></script>
</body></html>
```

Use the `embedKey` from **Settings** (or `GET /api/company/config`). A launcher button
appears bottom-right; clicking it opens the chat iframe served from the backend.

> No automated test runner is configured yet. Add Vitest + React Testing Library if
> you want unit/component coverage.

## Auth model

`login`/`register` return a JWT in the response body; `authApi` persists it to
`localStorage` and `baseApi` attaches it as `Authorization: Bearer`. Route guards
(`RequireAuth`/`RedirectIfAuthed`) gate on token presence and confirm via
`GET /auth/me` (a 401 clears the token and redirects to `/login`). Socket.IO
authenticates with the same token in the connection handshake.