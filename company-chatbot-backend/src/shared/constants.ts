// Ported from src/lib/constants.ts. AUTH_COOKIE_* dropped — auth is now Bearer.
export const MAX_CHAT_MESSAGE_LENGTH = 10000;
export const CHAT_RATE_LIMIT_MAX = 30;
export const CHAT_RATE_LIMIT_WINDOW_MS = 60_000;

// Public widget endpoint: tighter, keyed per visitor IP + embed key (abuse surface).
export const WIDGET_CHAT_RATE_LIMIT_MAX = 20;
export const WIDGET_CHAT_RATE_LIMIT_WINDOW_MS = 60_000;

// Auth endpoints: keyed per IP. Register additionally spends an OpenAI vector
// store call per attempt, so it's throttled tighter than login.
export const LOGIN_RATE_LIMIT_MAX = 10;
export const LOGIN_RATE_LIMIT_WINDOW_MS = 60_000;
export const REGISTER_RATE_LIMIT_MAX = 5;
export const REGISTER_RATE_LIMIT_WINDOW_MS = 60_000;

// Voice-call session minting is a real, billable OpenAI Realtime session (not
// a single completion call like chat), so it's throttled much tighter than
// WIDGET_CHAT_RATE_LIMIT_*. A second, longer-window check layers a daily cap
// on top since per-minute alone doesn't stop sustained low-and-slow abuse.
export const REALTIME_CALL_SESSION_RATE_LIMIT_MAX = 5;
export const REALTIME_CALL_SESSION_RATE_LIMIT_WINDOW_MS = 60_000;
export const REALTIME_CALL_SESSION_DAILY_RATE_LIMIT_MAX = 50;
export const REALTIME_CALL_SESSION_DAILY_RATE_LIMIT_WINDOW_MS = 24 * 60 * 60_000;

// Document search fires once per model-initiated tool call during a live
// call, not per user action, so it can be more generous than session minting.
export const REALTIME_CALL_SEARCH_RATE_LIMIT_MAX = 30;
export const REALTIME_CALL_SEARCH_RATE_LIMIT_WINDOW_MS = 60_000;

// Transcript persistence fires once per completed conversation turn.
export const REALTIME_CALL_TRANSCRIPT_RATE_LIMIT_MAX = 60;
export const REALTIME_CALL_TRANSCRIPT_RATE_LIMIT_WINDOW_MS = 60_000;

// Not company-configurable for MVP — matches how defaultBotConfig.model is a
// code constant rather than env-driven. gpt-realtime-mini is the current GA
// lightweight model (the older gpt-4o-mini-realtime-preview line predates the
// GA Realtime API shape this service now targets — see public-realtime-call.service.ts).
export const REALTIME_CALL_MODEL = 'gpt-realtime-mini';
export const REALTIME_CALL_VOICE = 'alloy';
