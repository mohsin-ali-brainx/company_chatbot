import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { COMPANY_MODEL, type CompanyDocument } from '../database/schemas/company.schema';
import { USER_MODEL, type UserDocument } from '../database/schemas/user.schema';
import { EmbedService } from '../widget/embed.service';
import { toCompanyConfigResponse } from './company.serializer';
import type { JwtPayload } from '../common/types/jwt-payload';
import type { UpdateCompanyConfigInput } from '../validation/company.schema';

@Injectable()
export class CompanyService {
  constructor(
    @InjectModel(COMPANY_MODEL) private readonly companyModel: Model<CompanyDocument>,
    @InjectModel(USER_MODEL) private readonly userModel: Model<UserDocument>,
    private readonly embed: EmbedService,
  ) {}

  private async loadPair(payload: JwtPayload) {
    const [company, user] = await Promise.all([
      this.companyModel.findById(payload.companyId),
      this.userModel.findById(payload.userId),
    ]);
    if (!company || !user || user.companyId.toString() !== payload.companyId) {
      throw new NotFoundException('Company not found');
    }
    return { company, user };
  }

  async getConfig(payload: JwtPayload) {
    const { company, user } = await this.loadPair(payload);
    await this.embed.ensureEmbedKey(company);
    return toCompanyConfigResponse(company, user);
  }

  async updateConfig(payload: JwtPayload, input: UpdateCompanyConfigInput) {
    const { company, user } = await this.loadPair(payload);
    await this.embed.ensureEmbedKey(company);

    company.name = input.companyName;
    company.chunkingConfig = input.chunkingConfig;
    company.botConfig = input.botConfig;
    company.widgetConfig = input.widgetConfig;
    company.markModified('chunkingConfig');
    company.markModified('botConfig');
    company.markModified('widgetConfig');
    await company.save();

    return toCompanyConfigResponse(company, user);
  }
}