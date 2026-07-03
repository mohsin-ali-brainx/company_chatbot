import { baseApi } from './baseApi';
import { clearAuthToken, setAuthToken } from '@/lib/auth/token';
import type { AuthResponseWithToken, MeResponse } from '@/types';
import type { LoginInput, RegisterInput } from '@/lib/validation/auth';

// register/login persist the returned JWT to localStorage; logout clears it.
export const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    register: builder.mutation<AuthResponseWithToken, RegisterInput>({
      query: (body) => ({ url: '/auth/register', method: 'POST', body }),
      invalidatesTags: ['User', 'Company'],
      async onQueryStarted(_arg, { queryFulfilled }) {
        const { data } = await queryFulfilled;
        if (data?.token) setAuthToken(data.token);
      },
    }),
    login: builder.mutation<AuthResponseWithToken, LoginInput>({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
      invalidatesTags: ['User', 'Company'],
      async onQueryStarted(_arg, { queryFulfilled }) {
        const { data } = await queryFulfilled;
        if (data?.token) setAuthToken(data.token);
      },
    }),
    logout: builder.mutation<{ success: true }, void>({
      query: () => ({ url: '/auth/logout', method: 'POST' }),
      invalidatesTags: ['User', 'Company'],
      async onQueryStarted(_arg, { queryFulfilled }) {
        try {
          await queryFulfilled;
        } finally {
          clearAuthToken();
        }
      },
    }),
    getMe: builder.query<MeResponse, void>({
      query: () => '/auth/me',
      providesTags: ['User', 'Company'],
    }),
  }),
});

export const { useRegisterMutation, useLoginMutation, useLogoutMutation, useGetMeQuery } = authApi;