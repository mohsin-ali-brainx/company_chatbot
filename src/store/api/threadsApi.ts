import { baseApi } from './baseApi';
import type { ChatThread, ThreadDetailResponse, ThreadsResponse } from '@/types';
import type { CreateThreadInput, UpdateThreadInput } from '@/lib/validation/chat';

export const threadsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getThreads: builder.query<ThreadsResponse, void>({
      query: () => '/threads',
      providesTags: (result) =>
        result
          ? [
              ...result.threads.map((thread) => ({ type: 'Thread' as const, id: thread.id })),
              { type: 'Thread', id: 'LIST' },
            ]
          : [{ type: 'Thread', id: 'LIST' }],
    }),
    createThread: builder.mutation<{ thread: ChatThread }, CreateThreadInput | void>({
      query: (body) => ({
        url: '/threads',
        method: 'POST',
        body: body ?? {},
      }),
      invalidatesTags: [{ type: 'Thread', id: 'LIST' }],
    }),
    getThread: builder.query<ThreadDetailResponse, string>({
      query: (id) => `/threads/${id}`,
      providesTags: (_result, _error, id) => [
        { type: 'Thread', id },
        { type: 'Message', id: `THREAD-${id}` },
      ],
    }),
    updateThread: builder.mutation<{ thread: ChatThread }, { id: string; title: string }>({
      query: ({ id, title }) => ({
        url: `/threads/${id}`,
        method: 'PATCH',
        body: { title } satisfies UpdateThreadInput,
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Thread', id },
        { type: 'Thread', id: 'LIST' },
      ],
    }),
    deleteThread: builder.mutation<{ success: true }, string>({
      query: (id) => ({
        url: `/threads/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: (_result, _error, id) => [
        { type: 'Thread', id },
        { type: 'Thread', id: 'LIST' },
        { type: 'Message', id: `THREAD-${id}` },
      ],
    }),
  }),
});

export const {
  useGetThreadsQuery,
  useCreateThreadMutation,
  useGetThreadQuery,
  useUpdateThreadMutation,
  useDeleteThreadMutation,
} = threadsApi;
