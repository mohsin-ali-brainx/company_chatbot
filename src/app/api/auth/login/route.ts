import { NextResponse } from 'next/server';
import { connectDB, getDatabaseErrorMessage, isDatabaseConnectionError } from '@/lib/db';
import { comparePassword } from '@/lib/auth/password';
import { toAuthResponse } from '@/lib/auth/serialize';
import { setAuthCookie } from '@/lib/auth/session';
import { signToken } from '@/lib/jwt';
import { jsonError, jsonSuccess, parseBody } from '@/lib/api-response';
import { loginSchema } from '@/lib/validation/auth';
import { CompanyModel, UserModel } from '@/models';

export async function POST(request: Request) {
  try {
    await connectDB();

    const body = await request.json();
    const parsed = parseBody(loginSchema, body);
    if (parsed instanceof NextResponse) {
      return parsed;
    }

    const { email, password } = parsed;

    const user = await UserModel.findOne({ email });
    if (!user) {
      return jsonError('Invalid email or password', 401);
    }

    const isValidPassword = await comparePassword(password, user.passwordHash);
    if (!isValidPassword) {
      return jsonError('Invalid email or password', 401);
    }

    const company = await CompanyModel.findById(user.companyId);
    if (!company) {
      return jsonError('Company not found for this account', 404);
    }

    const token = signToken({
      userId: user._id.toString(),
      companyId: company._id.toString(),
      email: user.email,
    });

    await setAuthCookie(token);

    return jsonSuccess(toAuthResponse(user, company));
  } catch (error) {
    console.error('Login error:', error);
    if (isDatabaseConnectionError(error)) {
      return jsonError(getDatabaseErrorMessage(), 503);
    }
    return jsonError('Unable to log in', 500);
  }
}
