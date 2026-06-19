import type { CompanyDocument, UserDocument } from '@/models';
import type { AuthResponse } from '@/types';

export function toAuthResponse(user: UserDocument, company: CompanyDocument): AuthResponse {
  return {
    user: {
      id: user._id.toString(),
      email: user.email,
      companyId: user.companyId.toString(),
    },
    company: {
      id: company._id.toString(),
      name: company.name,
      openaiVectorStoreId: company.openaiVectorStoreId,
    },
  };
}
