import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { MESSAGE_MODEL, type MessageDocument } from '../database/schemas/message.schema';
import { THREAD_MODEL, type ThreadDocument } from '../database/schemas/thread.schema';
import type { WidgetAnalyticsResponse } from '../common/types/dto';

const MIN_RANGE_DAYS = 7;
const MAX_RANGE_DAYS = 90;
const DEFAULT_RANGE_DAYS = 30;

// Ported from src/app/api/analytics/widget/route.ts — read-only rollups over
// Thread/Message docs already tagged source:'widget'.
@Injectable()
export class AnalyticsService {
  constructor(
    @InjectModel(THREAD_MODEL) private readonly threadModel: Model<ThreadDocument>,
    @InjectModel(MESSAGE_MODEL) private readonly messageModel: Model<MessageDocument>,
  ) {}

  static clampRangeDays(raw?: string): number {
    const parsed = raw ? Number.parseInt(raw, 10) : DEFAULT_RANGE_DAYS;
    if (!Number.isFinite(parsed)) return DEFAULT_RANGE_DAYS;
    return Math.min(MAX_RANGE_DAYS, Math.max(MIN_RANGE_DAYS, parsed));
  }

  async getWidgetAnalytics(companyIdStr: string, rangeDays: number): Promise<WidgetAnalyticsResponse> {
    const companyId = new Types.ObjectId(companyIdStr);

    const now = new Date();
    const startDate = new Date(now);
    startDate.setDate(startDate.getDate() - (rangeDays - 1));
    startDate.setHours(0, 0, 0, 0);

    const [dailyBuckets, messageStats, totalConversationsAllTime] = await Promise.all([
      this.threadModel.aggregate<{ _id: string; count: number }>([
        { $match: { companyId, source: 'widget', createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
      ]),
      this.messageModel.aggregate<{
        _id: null;
        totalMessages: number;
        totalPromptTokens: number;
        totalCompletionTokens: number;
      }>([
        { $match: { companyId, source: 'widget', createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: null,
            totalMessages: { $sum: 1 },
            totalPromptTokens: { $sum: '$promptTokens' },
            totalCompletionTokens: { $sum: '$completionTokens' },
          },
        },
      ]),
      this.threadModel.countDocuments({ companyId, source: 'widget' }),
    ]);

    const countsByDay = new Map(dailyBuckets.map((b) => [b._id, b.count]));
    const daily = Array.from({ length: rangeDays }, (_, index) => {
      const date = new Date(startDate);
      date.setDate(date.getDate() + index);
      const key = date.toISOString().slice(0, 10);
      return { date: key, conversations: countsByDay.get(key) ?? 0 };
    });

    const conversations = daily.reduce((sum, p) => sum + p.conversations, 0);
    const stats = messageStats[0];
    const messages = stats?.totalMessages ?? 0;
    const totalTokens = (stats?.totalPromptTokens ?? 0) + (stats?.totalCompletionTokens ?? 0);

    return {
      rangeDays,
      totalConversationsAllTime,
      conversations,
      messages,
      avgMessagesPerConversation: conversations > 0 ? messages / conversations : 0,
      totalTokens,
      daily,
    };
  }
}