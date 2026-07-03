import { baseApi } from './baseApi';
import type { WidgetAnalyticsResponse } from '@/types';

export const analyticsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getWidgetAnalytics: builder.query<WidgetAnalyticsResponse, { days?: number } | void>({
      query: (params) => ({
        url: '/analytics/widget',
        params: params?.days ? { days: params.days } : undefined,
      }),
    }),
  }),
});

export const { useGetWidgetAnalyticsQuery } = analyticsApi;
