import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { API_URL } from '@/config/env';
import { getAuthToken } from '@/lib/auth/token';
import type { HealthResponse } from '@/types';

// baseUrl is now the absolute NestJS origin, and auth is a Bearer header pulled
// from localStorage (no more credentials:'include' cookie).
export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: fetchBaseQuery({
    baseUrl: API_URL,
    prepareHeaders: (headers) => {
      headers.set('Accept', 'application/json');
      const token = getAuthToken();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      return headers;
    },
  }),
  tagTypes: ['User', 'Company', 'Document', 'Thread', 'Message'],
  endpoints: (builder) => ({
    getHealth: builder.query<HealthResponse, void>({
      query: () => '/health',
    }),
  }),
});

export const { useGetHealthQuery } = baseApi;