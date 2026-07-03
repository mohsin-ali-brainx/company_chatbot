import { NextResponse } from 'next/server';
import { connectDB, getDatabaseErrorMessage, isDatabaseConnectionError } from '@/lib/db';
import { hashPassword } from '@/lib/auth/password';
import { toAuthResponse } from '@/lib/auth/serialize';
import { setAuthCookie } from '@/lib/auth/session';
import { signToken } from '@/lib/jwt';
import { createCompanyVectorStore } from '@/lib/vector-store';
import { generateEmbedKey } from '@/lib/widget/embed';
import { jsonError, jsonSuccess, parseBody } from '@/lib/api-response';
import { registerSchema } from '@/lib/validation/auth';
import { CompanyModel, UserModel } from '@/models';

export async function POST(request: Request) {
  try {
    await connectDB();

    const body = await request.json();
    const parsed = parseBody(registerSchema, body);
    if (parsed instanceof NextResponse) {
      return parsed;
    }

    const { companyName, email, password } = parsed;

    const existingUser = await UserModel.findOne({ email });
    if (existingUser) {
      return jsonError('An account with this email already exists', 409);
    }

    const openaiVectorStoreId = await createCompanyVectorStore(companyName);

    const company = await CompanyModel.create({
      name: companyName,
      openaiVectorStoreId,
      embedKey: generateEmbedKey(),
    });

    const passwordHash = await hashPassword(password);

    const user = await UserModel.create({
      companyId: company._id,
      email,
      passwordHash,
    });

    const token = signToken({
      userId: user._id.toString(),
      companyId: company._id.toString(),
      email: user.email,
    });

    await setAuthCookie(token);

    return jsonSuccess(toAuthResponse(user, company), 201);
  } catch (error) {
    console.error('Register error:', error);
    if (isDatabaseConnectionError(error)) {
      return jsonError(getDatabaseErrorMessage(), 503);
    }
    return jsonError('Unable to create account', 500);
  }
}
