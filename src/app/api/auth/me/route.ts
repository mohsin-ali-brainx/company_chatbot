import { connectDB } from '@/lib/db';
import { toAuthResponse } from '@/lib/auth/serialize';
import { getAuthSession } from '@/lib/auth/session';
import { jsonError, jsonSuccess } from '@/lib/api-response';
import { CompanyModel, UserModel } from '@/models';

export async function GET() {
  try {
    const session = await getAuthSession();
    if (!session) {
      return jsonError('Unauthorized', 401);
    }

    await connectDB();

    const user = await UserModel.findById(session.userId);
    if (!user || user.companyId.toString() !== session.companyId) {
      return jsonError('Unauthorized', 401);
    }

    const company = await CompanyModel.findById(session.companyId);
    if (!company) {
      return jsonError('Company not found', 404);
    }

    return jsonSuccess(toAuthResponse(user, company));
  } catch (error) {
    console.error('Me error:', error);
    return jsonError('Unable to fetch session', 500);
  }
}
