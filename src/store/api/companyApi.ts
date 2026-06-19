import { baseApi } from './baseApi';
import type { CompanyConfigResponse } from '@/types';
import type { UpdateCompanyConfigInput } from '@/lib/validation/company';

export const companyApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getCompanyConfig: builder.query<CompanyConfigResponse, void>({
      query: () => '/company/config',
      providesTags: ['Company'],
    }),
    updateCompanyConfig: builder.mutation<CompanyConfigResponse, UpdateCompanyConfigInput>({
      query: (body) => ({
        url: '/company/config',
        method: 'PUT',
        body,
      }),
      invalidatesTags: ['Company', 'User'],
    }),
  }),
});

export const { useGetCompanyConfigQuery, useUpdateCompanyConfigMutation } = companyApi;
