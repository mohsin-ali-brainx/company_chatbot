import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type { BaseQueryFn, FetchArgs, FetchBaseQueryError } from '@reduxjs/toolkit/query/react';
import { API_URL } from '@/config/env';
import { clearAuthToken, getAuthToken } from '@/lib/auth/token';
import type { HealthResponse } from '@/types';

// baseUrl is now the absolute NestJS origin, and auth is a Bearer header pulled
// from localStorage (no more credentials:'include' cookie).
const rawBaseQuery = fetchBaseQuery({
  baseUrl: API_URL,
  prepareHeaders: (headers) => {
    headers.set('Accept', 'application/json');
    const token = getAuthToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  },
});

// F2: global 401 interceptor. RequireAuth only reacted to 401 on GET /auth/me;
// any other endpoint (e.g. mid-session token expiry) would leave the user
// stuck on a broken page. Any 401 from any endpoint now clears the token and
// bounces to /login.
const baseQueryWithReauth: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (
  args,
  api,
  extraOptions
) => {
  const result = await rawBaseQuery(args, api, extraOptions);
  if (result.error?.status === 401) {
    clearAuthToken();
    if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
  }
  return result;
};

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  tagTypes: ['User', 'Company', 'Document', 'Thread', 'Message'],
  endpoints: (builder) => ({
    getHealth: builder.query<HealthResponse, void>({
      query: () => '/health',
    }),
  }),
});

export const { useGetHealthQuery } = baseApi;