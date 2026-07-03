export const AUTH_COOKIE_NAME = 'auth_token';
export const AUTH_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;

export const MAX_CHAT_MESSAGE_LENGTH = 10000;
export const CHAT_RATE_LIMIT_MAX = 30;
export const CHAT_RATE_LIMIT_WINDOW_MS = 60_000;

// Public widget endpoint: tighter, keyed per visitor IP + embed key (abuse surface).
export const WIDGET_CHAT_RATE_LIMIT_MAX = 20;
export const WIDGET_CHAT_RATE_LIMIT_WINDOW_MS = 60_000;
