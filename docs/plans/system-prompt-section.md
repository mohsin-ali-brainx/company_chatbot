# Plan — "Main System Prompt" Section

> **Requirement (verbatim, team lead):** *"Would be good to have a section to add the Main System prompt for how the bot should interact."*
>
> Status of this document: **scope CONFIRMED — Option B, single global prompt.** No code has been changed yet.
>
> **Decisions (confirmed by team):**
> - Scope = **Option B** (guided section: prominence + helper text + example + character counter + max-length + reset-to-default).
> - Prompt model = **one global company-wide prompt** (no per-thread/per-bot overrides). Option C is out of scope.
> - Remaining defaults proposed below (max length = 8000, dedicated section, include reset) stand unless the team objects.

---

## 1. TL;DR — the surprising part

**This feature already exists and works end-to-end.** There is a live, editable **System prompt** field in Settings today, it is validated, persisted to MongoDB, and — critically — it is actually sent to OpenAI as the model's `instructions` on every chat turn. It is not scaffolding or dead config.

So the real question is not *"how do we build this"* but *"why does the team lead think it's missing, and what do they actually want?"* — see [§6 Interpretations](#6-interpretations--what-the-ask-probably-means) and [§8 Open questions](#8-open-questions).

The single most likely reason it reads as "missing": the field lives inside a card whose description says *"Defines how the assistant behaves during chat **in Phase 4**"* ([SettingsForm.tsx:195](../../src/components/settings/SettingsForm.tsx#L195)). That "Phase 4" wording makes it look unbuilt/future, and the field is visually grouped beneath model + temperature rather than presented as its own headline setting.

---

## 2. What the requirement means

Parsed literally, the ask has three parts:

| Phrase | Interpretation |
|---|---|
| "a section" | A distinct, discoverable area in the UI (implies: prominent, self-explanatory — not buried). |
| "to add the Main System prompt" | An editable text field where the operator writes the system/persona prompt. "Main" implies *the primary, global* prompt (as opposed to per-thread or per-message). |
| "for how the bot should interact" | The prompt governs tone, persona, guardrails, and answering behavior of the RAG chatbot. |

**Confidence: High** that this maps onto the existing `company.botConfig.systemPrompt`. There is no evidence of a *second* / hierarchical prompt concept anywhere in the codebase, so "Main" is read as emphasis, not as "one of several." (Flagged as a question in §8.)

---

## 3. Definition of done (the end result)

A company operator can, from the Settings page:

1. See a clearly-labeled, prominent section for the bot's system prompt, with a short explanation of what it does.
2. Read, edit, and save the prompt; saving persists it and the change takes effect on the **next** chat message.
3. Get sensible affordances: helpful placeholder/example, guidance text, character feedback, and validation errors that make sense.
4. Trust that it's live — no copy implying it's a future/"Phase 4" feature.

Most of #1–#2 already work. The gap is presentation, guidance, and copy (#3–#4).

---

## 4. Current state — evidence by layer

All confirmed by reading the code. **Confidence: High** unless noted.

| Layer | File / lines | State |
|---|---|---|
| DB schema | [Company.ts:32-36](../../src/models/Company.ts#L32-L36) | `botConfig.systemPrompt: { type: String, default: … }`. No length cap at DB level. |
| Default value | [Company.ts:10-15](../../src/models/Company.ts#L10-L15) | `defaultBotConfig.systemPrompt` = *"You are a helpful assistant for this company. Answer using the company knowledge base…"* |
| Zod (field) | [validation/auth.ts:34-38](../../src/lib/validation/auth.ts#L34-L38) | `systemPrompt: z.string().min(1)` — **min 1 char, no max, no trim.** |
| Zod (PUT body) | [validation/company.ts:11-27](../../src/lib/validation/company.ts#L11-L27) | `updateCompanyConfigSchema` includes `botConfig` (with `model` narrowed to `BOT_MODEL_OPTIONS`). |
| API — GET | [company/config/route.ts:10-32](../../src/app/api/company/config/route.ts#L10-L32) | Returns `botConfig` via serializer. |
| API — PUT | [company/config/route.ts:34-69](../../src/app/api/company/config/route.ts#L34-L69) | Writes `company.botConfig = parsed.botConfig` (line ~56), `markModified('botConfig')`, saves. Persists `systemPrompt`. |
| Serializer | [company/serialize.ts:5-27](../../src/lib/company/serialize.ts#L5-L27) | `toCompanyConfigResponse` returns `botConfig.systemPrompt` (falls back to `''`). |
| Client cache | [store/api/companyApi.ts](../../src/store/api/companyApi.ts) | `useGetCompanyConfigQuery`, `useUpdateCompanyConfigMutation` (invalidate `Company`/`User`). |
| Shared types | [types/index.ts](../../src/types/index.ts) | `CompanyConfigResponse.botConfig: BotConfig` — `systemPrompt` included. |
| **UI editor** | [SettingsForm.tsx:198-208](../../src/components/settings/SettingsForm.tsx#L198-L208) | **Live `Textarea` labeled "System prompt", `required`, bound to `form.botConfig.systemPrompt`.** |
| UI primitive | [ui/Textarea.tsx](../../src/components/ui/Textarea.tsx) | Exists (`min-h-32`, supports `label`/`error`). |
| **Runtime consumption** | [chat/stream.ts:44-51](../../src/lib/chat/stream.ts#L44-L51) | `openai.responses.create({ instructions: config.systemPrompt, … })` — **the prompt is applied.** Sourced from [chat/route.ts:96](../../src/app/api/chat/route.ts#L96). |

**Bottom line:** the pipeline is complete and functional. The prompt genuinely steers the bot.

---

## 5. Gap analysis — what's actually weak

These are real, if small, and explain the feedback:

1. **Misleading copy.** [SettingsForm.tsx:195](../../src/components/settings/SettingsForm.tsx#L195): *"…during chat in Phase 4."* Reads as not-yet-active. **This is the #1 reason to suspect the team lead thinks it's missing.**
2. **Low prominence / discoverability.** The prompt sits inside a "Bot configuration" card *below* — visually co-equal with — model and temperature. For the single most behavior-defining setting, that's underweighted. No dedicated header like "How your bot should interact."
3. **No guidance.** No description of what a system prompt is, no example, no placeholder text to help a non-technical operator write a good one.
4. **Thin validation & feedback.** Only `min(1)`. No max length (a pathological 100k-char prompt would be accepted and sent to OpenAI every turn, inflating token cost/latency), no character counter, no "unsaved changes" indicator.
5. **No reset-to-default.** Operator can't easily restore the sensible default in [Company.ts:10-15](../../src/models/Company.ts#L10-L15).

Not gaps (already fine): persistence, runtime application, multi-tenant scoping, RTK cache invalidation.

---

## 6. Interpretations — what the ask probably means

Because the literal feature exists, scope depends entirely on intent. Three coherent readings:

### Option A — "It's already there; make it obvious." (Smallest)
Assume the team lead didn't realize it exists. Fix the misleading copy, give the prompt its own clearly-labeled section with a one-line explanation, and (optionally) confirm live status. **Effort: ~1–2 hrs, front-end + copy only. No API/DB/validation changes.**

### Option B — "Make it a proper, guided section." (Recommended)
Everything in A, plus real UX affordances: helper/example text, placeholder, character counter, a sane max-length (both Zod and UI), and a "Reset to default" button. **Effort: ~half a day. Touches UI + one Zod line; no DB migration.**

### Option C — "Richer prompt management." (Largest — likely beyond intent)
Everything in B, plus some of: prompt templates/presets, live preview ("try this prompt"), version history / audit, or **per-thread prompt overrides** (a genuinely new concept requiring schema + chat-route changes). **Effort: multi-day; needs its own design.** Only if the team lead means more than a single global prompt.

**Recommendation: Option B.** It satisfies the literal request, closes the real gaps from §5, and doesn't over-build. A is viable if they just overlooked the field; C should not start without explicit direction (see §8).

---

## 7. Proposed changes (Option B)

Scoped, low-risk, no data migration.

### 7.1 UI — [SettingsForm.tsx](../../src/components/settings/SettingsForm.tsx)
- Split the "Bot configuration" card so the **System prompt is its own section/card** at the top, titled e.g. *"System prompt — how your bot should interact."*
- Rewrite the description ([line 195](../../src/components/settings/SettingsForm.tsx#L195)) to remove "Phase 4" and explain effect + that it applies to new messages.
- Add a `placeholder` with a concrete example prompt.
- Add helper text (what a system prompt does, 1–2 lines).
- Add a live **character counter** and surface a max-length error via the `Textarea` `error` prop.
- Add a **"Reset to default"** button that repopulates the field from the shared default.
- Keep model + temperature in a separate/secondary card.

### 7.2 Validation — [validation/auth.ts:34-38](../../src/lib/validation/auth.ts#L34-L38)
- Change `systemPrompt: z.string().min(1)` → `z.string().trim().min(1).max(N)` (propose **N = 8000** chars; confirm in §8). This is the only non-UI change and it's a single line; the API and client inherit it automatically.

### 7.3 Shared default (avoid magic strings)
- Export the default system prompt from a single source (already in [Company.ts:10-15](../../src/models/Company.ts#L10-L15) as `defaultBotConfig`) and reuse it in the UI "Reset to default" action rather than re-hardcoding the string.

### 7.4 Explicitly out of scope for B
- No DB schema change (field already exists).
- No new API endpoint (existing `PUT /api/company/config` already accepts it).
- No per-thread override, presets, preview, or versioning (that's Option C).

---

## 8. Open questions

**Resolved:**
1. ~~Did the team lead realize the field exists?~~ → Building **Option B** regardless; misleading "Phase 4" copy is the likely cause and is being fixed.
2. ~~Does "Main" imply multiple prompts / a hierarchy?~~ → **No. One global prompt.** Per-thread/per-bot overrides are out of scope.
5. ~~Presets/templates/preview/versioning now?~~ → **Deferred** (that's Option C).

**Remaining — proposed defaults stand unless the team objects:**
3. **Max prompt length** → defaulting to **8000 chars** (both Zod and UI counter). Flag if a different cap is preferred.
4. **Reset to default** → **included** (cheap, useful).
6. **Placement** → **dedicated top-level section**, separated from model + temperature.

---

## 9. Risks & notes
- **Low risk overall** — mostly presentational; the one logic change (max-length) is additive and backward-compatible with existing stored prompts (all current values are short).
- **Copy accuracy:** whatever wording we ship must match reality — the prompt *does* apply immediately to the next message (no deploy/rebuild needed), because it's read per-request in [chat/route.ts:96](../../src/app/api/chat/route.ts#L96).
- **Testing:** no automated tests exist for settings today; verification would be manual (edit prompt → save → send a chat message → confirm behavior change), plus a type-check.

---

## 10. Recommendation

**Confirmed: proceed with Option B, single global prompt.** Implementation touches [SettingsForm.tsx](../../src/components/settings/SettingsForm.tsx) (UI) and one line in [validation/auth.ts](../../src/lib/validation/auth.ts) (max-length); no DB migration, no new endpoint. Ready to implement on request.
