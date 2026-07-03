import mongoose from 'mongoose';
import { AuthError } from '@/lib/auth/errors';
import { requireApiAuth } from '@/lib/auth/api';
import { connectDB } from '@/lib/db';
import { jsonError, jsonSuccess } from '@/lib/api-response';
import { MessageModel, ThreadModel } from '@/models';
import type { WidgetAnalyticsResponse } from '@/types';

const MIN_RANGE_DAYS = 7;
const MAX_RANGE_DAYS = 90;
const DEFAULT_RANGE_DAYS = 30;

function clampRangeDays(raw: string | null): number {
  const parsed = raw ? Number.parseInt(raw, 10) : DEFAULT_RANGE_DAYS;
  if (!Number.isFinite(parsed)) return DEFAULT_RANGE_DAYS;
  return Math.min(MAX_RANGE_DAYS, Math.max(MIN_RANGE_DAYS, parsed));
}

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

// Widget usage analytics: aggregates Thread/Message docs already tagged
// source:'widget' (Phase 1/2). No new write path — read-only rollups.
export async function GET(request: Request) {
  try {
    const session = await requireApiAuth();
    await connectDB();

    const rangeDays = clampRangeDays(new URL(request.url).searchParams.get('days'));
    const companyId = new mongoose.Types.ObjectId(session.companyId);

    const now = new Date();
    const startDate = new Date(now);
    startDate.setDate(startDate.getDate() - (rangeDays - 1));
    startDate.setHours(0, 0, 0, 0);

    const [dailyBuckets, messageStats, totalConversationsAllTime] = await Promise.all([
      ThreadModel.aggregate<{ _id: string; count: number }>([
        { $match: { companyId, source: 'widget', createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
      ]),
      MessageModel.aggregate<{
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
      ThreadModel.countDocuments({ companyId, source: 'widget' }),
    ]);

    const countsByDay = new Map(dailyBuckets.map((bucket) => [bucket._id, bucket.count]));
    const daily = Array.from({ length: rangeDays }, (_, index) => {
      const date = new Date(startDate);
      date.setDate(date.getDate() + index);
      const key = dayKey(date);
      return { date: key, conversations: countsByDay.get(key) ?? 0 };
    });

    const conversations = daily.reduce((sum, point) => sum + point.conversations, 0);
    const stats = messageStats[0];
    const messages = stats?.totalMessages ?? 0;
    const totalTokens = (stats?.totalPromptTokens ?? 0) + (stats?.totalCompletionTokens ?? 0);

    const response: WidgetAnalyticsResponse = {
      rangeDays,
      totalConversationsAllTime,
      conversations,
      messages,
      avgMessagesPerConversation: conversations > 0 ? messages / conversations : 0,
      totalTokens,
      daily,
    };

    return jsonSuccess(response);
  } catch (error) {
    if (error instanceof AuthError) {
      return jsonError(error.message, error.status);
    }
    console.error('Widget analytics error:', error);
    return jsonError('Unable to load analytics', 500);
  }
}
