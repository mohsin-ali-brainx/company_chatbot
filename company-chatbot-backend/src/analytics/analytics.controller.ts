import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { JwtPayload } from '../common/types/jwt-payload';
import { AnalyticsService } from './analytics.service';

@Controller('analytics')
@UseGuards(JwtAuthGuard)
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('widget')
  widget(@CurrentUser() user: JwtPayload, @Query('days') days?: string) {
    const rangeDays = AnalyticsService.clampRangeDays(days);
    return this.analytics.getWidgetAnalytics(user.companyId, rangeDays);
  }
}