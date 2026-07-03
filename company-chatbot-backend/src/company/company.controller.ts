import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  updateCompanyConfigSchema,
  type UpdateCompanyConfigInput,
} from '../validation/company.schema';
import type { JwtPayload } from '../common/types/jwt-payload';
import { CompanyService } from './company.service';

@Controller('company/config')
@UseGuards(JwtAuthGuard)
export class CompanyController {
  constructor(private readonly company: CompanyService) {}

  @Get()
  get(@CurrentUser() user: JwtPayload) {
    return this.company.getConfig(user);
  }

  @Put()
  update(
    @CurrentUser() user: JwtPayload,
    @Body(new ZodValidationPipe(updateCompanyConfigSchema)) body: UpdateCompanyConfigInput,
  ) {
    return this.company.updateConfig(user, body);
  }
}