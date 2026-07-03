import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, Model } from 'mongoose';
import { COMPANY_MODEL, type CompanyDocument } from '../database/schemas/company.schema';
import type { Env } from '../config/env.validation';
import { generateEmbedKey } from './embed.util';

// Model-backed ports of src/lib/widget/embed.ts.
@Injectable()
export class EmbedService {
  constructor(
    @InjectModel(COMPANY_MODEL) private readonly companyModel: Model<CompanyDocument>,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Anonymous public-widget entry point. Returns null for missing/malformed keys. */
  async resolveCompanyByEmbedKey(
    embedKey: string,
  ): Promise<HydratedDocument<CompanyDocument> | null> {
    if (!embedKey || !embedKey.startsWith('pk_')) {
      return null;
    }
    return this.companyModel.findOne({ embedKey });
  }

  /** Backfills an embed key for companies created before the widget feature (self-heal). */
  async ensureEmbedKey(company: HydratedDocument<CompanyDocument>): Promise<string> {
    if (company.embedKey) {
      return company.embedKey;
    }
    company.embedKey = generateEmbedKey();
    await company.save();
    return company.embedKey;
  }

  /** Stable public base URL of this backend — used to build the widget snippet + iframe src. */
  getPublicAppUrl(): string {
    return this.config.get('PUBLIC_APP_URL', { infer: true }).replace(/\/$/, '');
  }
}