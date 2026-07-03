// Central place for the two backend origins the SPA talks to. In the monolith
// these were relative (same origin); now they are configurable absolute URLs.
export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:4000';