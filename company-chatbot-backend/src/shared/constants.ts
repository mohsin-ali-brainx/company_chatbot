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
