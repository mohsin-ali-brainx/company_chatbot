import type { CompanyDocument } from '../database/schemas/company.schema';
import type { UserDocument } from '../database/schemas/user.schema';
import type { AuthResponse } from '../common/types/dto';

// Ported from src/lib/auth/serialize.ts.
export function toAuthResponse(
  user: UserDocument,
  company: CompanyDocument,
): AuthResponse {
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