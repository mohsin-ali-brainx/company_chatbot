import { AuthError } from '@/lib/auth/errors';
import { requireApiAuth } from '@/lib/auth/api';
import { toCompanyConfigResponse } from '@/lib/company/serialize';
import { connectDB } from '@/lib/db';
import { jsonError, jsonSuccess, parseBody } from '@/lib/api-response';
import { updateCompanyConfigSchema } from '@/lib/validation/company';
import { CompanyModel, UserModel } from '@/models';
import { NextResponse } from 'next/server';

export async function GET() {
  try {
    const session = await requireApiAuth();
    await connectDB();

    const [company, user] = await Promise.all([
      CompanyModel.findById(session.companyId),
      UserModel.findById(session.userId),
    ]);

    if (!company || !user || user.companyId.toString() !== session.companyId) {
      return jsonError('Company not found', 404);
    }

    return jsonSuccess(toCompanyConfigResponse(company, user));
  } catch (error) {
    if (error instanceof AuthError) {
      return jsonError(error.message, error.status);
    }
    console.error('Get company config error:', error);
    return jsonError('Unable to fetch company settings', 500);
  }
}

export async function PUT(request: Request) {
  try {
    const session = await requireApiAuth();
    await connectDB();

    const body = await request.json();
    const parsed = parseBody(updateCompanyConfigSchema, body);
    if (parsed instanceof NextResponse) {
      return parsed;
    }

    const [company, user] = await Promise.all([
      CompanyModel.findById(session.companyId),
      UserModel.findById(session.userId),
    ]);

    if (!company || !user || user.companyId.toString() !== session.companyId) {
      return jsonError('Company not found', 404);
    }

    company.name = parsed.companyName;
    company.chunkingConfig = parsed.chunkingConfig;
    company.botConfig = parsed.botConfig;
    company.markModified('chunkingConfig');
    company.markModified('botConfig');
    await company.save();

    return jsonSuccess(toCompanyConfigResponse(company, user));
  } catch (error) {
    if (error instanceof AuthError) {
      return jsonError(error.message, error.status);
    }
    console.error('Update company config error:', error);
    return jsonError('Unable to save company settings', 500);
  }
}
