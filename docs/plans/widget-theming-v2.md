# Plan — Widget Theming v2 (Launcher Icon, Font, Deeper Customization)

> **Requirement (verbatim):** *"...they can make they own personal changes to the widget like can change the icon appearing, font size, and some other adjust to fully match the look and feel of their own website."*
>
> Status: **scope CONFIRMED.** No code changed yet.
>
> **Decisions (confirmed by team):**
> - **Launcher icon** = reuse `avatarUrl` (one image field, shown in both launcher button and panel header).
> - **Font** = size (`sm/md/lg`) + family from a bundled preset list (no arbitrary/external font URLs).
> - **Other adjustments** (all three, not just border radius): **border radius**, **panel size (width/height)**, **hide header chrome**.
> - **Tier 2 (custom CSS)** is roadmapped as the **next** phase after this one — not built now, but expected to follow.

---

## 1. What the requirement means

Companies embedding the widget want to go beyond "pick a color" and make it **visually blend into their own site**: a custom launcher icon (not just our chat-bubble SVG), typography that matches their brand, and other cosmetic adjustments (shape, size, chrome).

**Current state** (Phase 1/2 `widgetConfig`, [validation/auth.ts:40-48](../../src/lib/validation/auth.ts#L40-L48)): `enabled`, `primaryColor`, `welcomeMessage`, `botName`, `position` (corner), `theme` (light/dark), `avatarUrl` (shown in the **panel header**, not the launcher button). The floating launcher button itself is always our fixed chat-bubble SVG icon, and font is whatever the browser default is inside the iframe — genuinely not customizable today. So the ask is real and not yet covered.

---

## 2. Where the real decisions are

This feature can be small or open-ended depending on three questions:

### A. How much customization, and how is it exposed?
- **Tier 1 — more structured fields** (consistent with the "small themable set" philosophy from Phase 1/2): add a handful of named settings — launcher icon (image URL or emoji), font family (pick from a safe preset list), font size, corner radius / bubble shape, and a toggle to hide our header chrome. Same pattern as today: a form in Settings, validated, applied via inline styles/CSS variables in the iframe.
- **Tier 2 — a "Custom CSS" escape hatch**: on top of Tier 1, let advanced customers paste raw CSS that gets scoped and injected into the embed page. Far more powerful (genuinely "fully match the look and feel"), but bigger surface: needs CSS sanitization/scoping so a customer can't break the layout or exfiltrate data via `@import`/`url()` tricks, and it's harder to support ("why does my widget look broken" becomes a CSS debugging session).
- **Tier 3 — full custom HTML/JS template**: out of scope — that's no longer "a small UI," it's a page builder.

**My recommendation: Tier 1 now.** It's the natural continuation of what's already built (same pattern as Phase 2's theme/position/avatar), ships fast, and covers the literal ask (icon, font size, "some other adjustments"). Tier 2 (custom CSS) is worth doing *later* if customers specifically ask for pixel-perfect brand matching beyond structured fields — flagged as a fast-follow, not blocking.

### B. Launcher icon: what kind of "icon" exactly?
Three different features hide under "change the icon":
1. **Custom image** (upload or paste a URL) — replaces our SVG bubble with their logo/icon. Most likely what's meant.
2. **Choose from an icon set** (a handful of built-in shapes/emoji) — simpler, no upload/hosting concerns, less flexible.
3. **Both** — image URL if provided, else a small icon-picker fallback.

We already have `avatarUrl` for the **panel header**. The natural move is to reuse the *same* image for the **launcher button** too (one field, two places it shows up) rather than adding a second image field — simpler for the operator, and avoids "why are there two logo fields" confusion. Worth confirming this is the intended relationship.

### C. Font: how far?
- **Font size only** (small, medium, large) — trivial, low risk, covers "font size" literally.
- **Font size + font family**, picked from a **preset list** of safe, already-available fonts (system UI stack + a small set of Google Fonts we explicitly support, loaded via `next/font` or a `<link>` in the embed page) — covers "match my brand's font" without letting a customer inject arbitrary font URLs (which would mean fetching third-party resources into our page — a minor supply-chain/privacy consideration worth avoiding for v1).
- **Arbitrary font family / URL** — most flexible, but customer-supplied font URLs loaded into our page are a bigger trust/perf/CSP surface (arbitrary cross-origin resource loads) — recommend avoiding this unless there's a clear need.

**Recommendation: font size + family-from-preset-list.**

---

## 3. Confirmed v1 scope

Extend `widgetConfig` with:

| Field | Type | Notes |
|---|---|---|
| `launcherIcon` | `'default' \| 'logo'` | `'logo'` reuses `avatarUrl` as the launcher button image; `'default'` keeps our SVG. No second image field. |
| `fontFamily` | enum, e.g. `'system' \| 'inter' \| 'roboto' \| 'georgia'` | Bundled preset list only — no arbitrary/external font URLs. |
| `fontSize` | `'sm' \| 'md' \| 'lg'` | Scales message/composer text (e.g. 13/14/16px). |
| `borderRadius` | `'rounded' \| 'square'` | Corner rounding on the launcher + panel + bubbles. |
| `panelWidth` | number (px) | Custom panel width; validated to a sane range (e.g. 300–480). |
| `panelHeight` | number (px) | Custom panel height; validated to a sane range (e.g. 400–720). |
| `hideHeader` | `boolean` | Hides the bot-name/avatar header bar for a more minimal, blended-in look. |

**Changes required** (same layered pattern as Phase 1/2 — low risk, no migration):
1. **Schema** — extend `widgetConfigSchema` ([validation/auth.ts](../../src/lib/validation/auth.ts)) with the new enums/numbers + defaults in `defaultWidgetConfig` ([Company.ts](../../src/models/Company.ts)).
2. **Model** — add the new sub-fields to the Mongoose `widgetConfig` block ([Company.ts](../../src/models/Company.ts)).
3. **Serializer** — include new fields in `toCompanyConfigResponse` ([serialize.ts](../../src/lib/company/serialize.ts)) and the public `/api/public/widget-config` response ([route.ts](../../src/app/api/public/widget-config/route.ts)) so the loader can render the right launcher icon/shape/size without a full page load.
4. **WidgetChat** — apply `fontFamily`/`fontSize`/`borderRadius`/`hideHeader` via CSS variables or inline styles ([WidgetChat.tsx](../../src/components/widget/WidgetChat.tsx)); swap in `avatarUrl` for the launcher icon when `launcherIcon==='logo'`.
5. **Loader script** ([widget.js/route.ts](../../src/app/widget.js/route.ts)) — render the launcher button with the logo image, apply `borderRadius` to the button shape, and size the iframe using `panelWidth`/`panelHeight` — it already fetches `/api/public/widget-config`, just needs the new fields threaded through.
6. **Settings UI** ([SettingsForm.tsx](../../src/components/settings/SettingsForm.tsx)) — add controls for all new fields; the existing live preview ([WidgetChat](../../src/components/widget/WidgetChat.tsx) in preview mode) reflects them immediately, including resizing the preview box to `panelWidth`/`panelHeight`.
7. **Font loading** — preset fonts beyond system defaults bundled via `next/font/google` imported once in `/embed/[embedKey]/page.tsx`, so no per-customer font URL fetching is introduced.

No new endpoints, no data migration, no new abuse surface — purely additive to the existing config object.

## 3a. Roadmapped next (Tier 2 — not built now)
Confirmed as the **next phase after this one**: a sanitized custom-CSS injection escape hatch for power users who need pixel-perfect matching beyond structured fields. Needs its own design pass (sanitization/scoping strategy, support implications) before starting — not scoped further here.

---

## 4. Not recommended for v1 (flag if you disagree)
- **Custom CSS injection** (Tier 2) — real "fully match the look and feel" power, but meaningfully bigger scope (sanitization, support burden). Good fast-follow once Tier 1 ships and if customers ask for more.
- **Arbitrary font URLs / custom logo upload storage** — image hosting (vs. just a URL field) would need file upload + storage (S3/equivalent) which doesn't exist in this app yet for anything except OpenAI-hosted documents. Recommend URL-only for now (matches how `avatarUrl` already works).
- **Launcher icon separate from panel avatar** — recommend one shared image field (§2B) unless you specifically want them independent.

---

## 5. Open questions — RESOLVED

All confirmed by the team:
1. ~~Launcher icon field?~~ → **Reuse `avatarUrl`.**
2. ~~Font depth?~~ → **Size + family from presets**, no external font URLs.
3. ~~Other adjustments?~~ → **Border radius + panel size (width/height) + hide header chrome** — all three.
4. ~~Custom CSS roadmap?~~ → **Yes, roadmapped as the next phase** after this one ships.

---

## 6. Recommendation — CONFIRMED
Build the scope in §3 (icon reuse, font size+family presets, border radius, panel size, hide-header). Ready to implement on request. Tier 2 (custom CSS, §3a) is queued as the next phase once this ships — will need its own scoping pass for sanitization strategy before starting.
