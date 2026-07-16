# Voice Calling in the Chat Widget

How the live voice-call feature works end to end: architecture, the call flow, and the
function-calling mechanism used for RAG grounding.

## Overview

The embeddable chat widget can now run a live voice conversation instead of text chat,
powered by OpenAI's **Realtime API**. Audio flows directly between the visitor's browser
and OpenAI over **WebRTC** — our backend is never in the audio path. The backend's only
job is to mint a short-lived credential and answer two support calls (document search,
transcript logging) during the call.

Key properties:
- **Per-tenant opt-in.** `Company.widgetConfig.voiceEnabled` (default `false`). Companies
  turn it on in Settings.
- **Same knowledge base as text chat.** The voice bot searches the company's uploaded
  documents via function calling — not just a system-prompt personality.
- **Transcribed and logged.** Every turn (visitor and bot) is transcribed and saved as a
  `Message` with `source: 'call'`, visible in the dashboard inbox like any other thread.
- **Capped duration.** Calls auto-end after a configurable time limit (default 10 min).

## Why direct WebRTC (not audio through our server)

OpenAI's Realtime API supports two transports: WebSocket (server-to-server) and WebRTC
(browser-to-OpenAI). We use WebRTC because:
- Lowest latency — audio doesn't hop through our backend.
- Our server never handles raw audio, so no streaming/bandwidth cost on our side.
- It's OpenAI's documented pattern for browser clients.

The tradeoff: our backend can't monitor or forcibly cut off an in-progress call (it's not
in the audio path), so duration is capped client-side instead.

## The call flow, step by step

1. **Visitor clicks the phone icon** in the widget header. The panel switches from the
   text-chat view to `CallView`, which offers a "Start call" button.

2. **Mic permission requested first.** Before contacting our backend at all, the browser
   asks for microphone access. This has to happen first because the credential minted in
   the next step expires in ~60 seconds — we don't want to burn that window on a
   permission dialog.

3. **Frontend asks our backend to mint a session** —
   `POST /api/public/realtime/session { embedKey, visitorId, threadId? }`.
   The backend:
   - Resolves the company by embed key, checks `voiceEnabled === true`.
   - Finds or creates a `Thread` with `source: 'call'` (reused across reconnects via a
     `threadId` cached in `localStorage`, separate from the text-chat thread id).
   - Calls `openai.realtime.clientSecrets.create()`, passing:
     - The company's own bot instructions (`botConfig.systemPrompt`) plus an addendum
       telling the model to use the search tool for company-specific questions.
     - The `search_documents` function tool definition (see below).
     - Audio config: `whisper-1` transcription on the input side (so the visitor's speech
       becomes text we can log) and voice `alloy` on the output side.
   - Returns a short-lived **ephemeral client secret**, the thread id, and
     `maxDurationSeconds` — never the full OpenAI session config, so nothing about the
     company's prompt or tools leaks to the browser beyond what's needed.

4. **Frontend opens a WebRTC connection directly to OpenAI**, not through our backend:
   - Creates an `RTCPeerConnection`, attaches the mic track, opens a data channel for
     Realtime events.
   - Creates an SDP offer and `POST`s it to `https://api.openai.com/v1/realtime/calls`,
     authenticated with the ephemeral client secret (not our API key — the browser never
     sees that).
   - Applies OpenAI's SDP answer. From here, audio streams peer-to-peer between the
     browser and OpenAI; a hidden `<audio>` element plays the bot's voice.

5. **Call is live.** The visitor talks, OpenAI's server-side voice-activity detection
   decides when a turn ends, transcribes it, and the model responds — all inside the
   Realtime session. Two things happen on our side during this, over the data channel:

   - **Function calling for RAG** (see next section) — whenever the model needs company
     knowledge to answer.
   - **Transcript logging** — every time a turn completes (visitor speech transcribed, or
     bot response finished), the frontend `POST`s it to
     `/api/public/realtime/transcript { threadId, role, content, externalTurnId }`.
     This is fire-and-forget with one retry — it must never block the live call. The
     `externalTurnId` (OpenAI's own event/item id) is stored under a unique index, so a
     retried POST for the same turn returns the existing message instead of duplicating it.
     Because logging happens continuously rather than all at once at hangup, a dropped
     connection doesn't lose the transcript.

6. **Call ends** one of three ways: visitor clicks "End call", the duration cap timer
   fires, or an error occurs. In all cases the frontend tears down the peer connection,
   stops the mic track, and closes the data channel.

## Function calling: how voice answers from company documents

This is the piece that makes the voice bot as knowledgeable as text chat, instead of just
running off the system prompt.

Text chat grounds its answers using the Responses API's built-in `file_search` tool. The
Realtime API has no equivalent built-in tool, so we wire the same underlying capability
(`vectorStores.search`) through an explicit **function call round trip**:

1. When minting the session, we declare one function tool:
   ```
   search_documents(query: string)
   → "Search this company's knowledge base... Call this before answering
      any question about the company, its products, services, policies,
      or documentation."
   ```
   The model decides on its own, based on this description, when a question needs a
   document lookup versus when it can answer directly.

2. Mid-call, when the model wants to use it, it emits a `response.function_call_arguments.done`
   event over the WebRTC data channel — pure client↔OpenAI signaling, our backend isn't
   involved yet.

3. The frontend intercepts that event and calls our backend:
   `POST /api/public/realtime/search { embedKey, threadId, query }`.

4. The backend runs `openai.vectorStores.search(vectorStoreId, { query, max_num_results: 5 })`
   against the **same vector store** that document uploads already populate for text chat —
   no separate ingestion pipeline, no data duplication. Results are trimmed to
   `{ filename, score, content }` and capped in length.

5. The frontend sends the results back into the live session as the function's output
   (`conversation.item.create` with `type: function_call_output`, then `response.create`
   to prompt the model to continue), and the model speaks its grounded answer.

So the loop is: **model asks a question of the knowledge base mid-conversation → our
backend runs the search → answer gets fed back into the same live call** — all while the
visitor is still on the line, typically completing before it becomes a noticeable pause.

## What's on each side

**Backend** (`company-chatbot-backend/src/public-widget/public-realtime-call.*`)
- `POST /session` — mints the ephemeral credential, enforces `voiceEnabled` + rate limits.
- `POST /search` — RAG lookup against the company's vector store.
- `POST /transcript` — idempotent transcript persistence, emits realtime dashboard events.

**Frontend**
- `useRealtimeCall` hook — the state machine (`idle → requesting-session → connecting →
  active → ended`, `error` reachable from any step) and all WebRTC/data-channel plumbing.
- `lib/realtimeCall.ts` — pure helpers for parsing Realtime events (function calls,
  completed turns, errors) out of the hook, so they're independently unit-testable.
- `CallView.tsx` — the UI: mic/phone icons, live transcript feed, Start/Mute/End buttons.
- `WidgetChat.tsx` — the phone-icon toggle that switches the panel between chat and call.

## Guardrails already in place

- **Rate limits**: session minting is capped tightly (5/min, 50/day per embed key + IP) since
  each one is a billable Realtime session; search and transcript calls are more generous
  since they fire automatically during a call, not per user click.
- **Duration cap**: `REALTIME_CALL_MAX_DURATION_SECONDS` (default 600s), enforced client-side
  via a timer started when the call goes active. Advisory only — a modified client could
  ignore it, since the backend has no way to force-close a WebRTC session it isn't part of.
- **Dev mode**: without a real OpenAI key, the session endpoint returns `{ mock: true }` and
  the frontend immediately shows "Voice calls are unavailable in this environment" rather
  than attempting a connection that would hang.
- **iframe mic permission**: the widget loader sets `allow="microphone"` on the embed
  iframe — required for `getUserMedia` to work at all once the widget is embedded
  cross-origin on a real customer site (it would otherwise work when testing `/embed/:key`
  directly and silently fail for real customers).

## Known gaps (not yet built)

- `Thread.callDurationSeconds` / `callEndReason` fields exist in the schema but nothing
  writes them yet — no call-end persistence endpoint has been built.
