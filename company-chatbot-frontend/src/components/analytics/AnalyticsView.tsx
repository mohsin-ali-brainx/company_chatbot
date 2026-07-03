'use client';

import { Card, CardHeader, Skeleton, SkeletonText } from '@/components/ui';
import { useGetWidgetAnalyticsQuery } from '@/store/api';

function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <p className="text-sm text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-navy">{value}</p>
      {hint ? <p className="mt-1 text-xs text-gray-400">{hint}</p> : null}
    </Card>
  );
}

function DailyBarChart({ daily }: { daily: { date: string; conversations: number }[] }) {
  const max = Math.max(1, ...daily.map((point) => point.conversations));

  return (
    <div className="flex h-40 items-end gap-1">
      {daily.map((point) => {
        const heightPct = Math.max(2, (point.conversations / max) * 100);
        return (
          <div
            key={point.date}
            className="group relative flex-1"
            title={`${point.date}: ${point.conversations} conversation${point.conversations === 1 ? '' : 's'}`}
          >
            <div
              className="w-full rounded-sm bg-brand transition-opacity group-hover:opacity-80"
              style={{ height: `${heightPct}%` }}
            />
          </div>
        );
      })}
    </div>
  );
}

export function AnalyticsView() {
  const { data, isLoading, isError, refetch } = useGetWidgetAnalyticsQuery({ days: 30 });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Card key={index}>
              <Skeleton className="h-4 w-20" />
              <Skeleton className="mt-2 h-8 w-16" />
            </Card>
          ))}
        </div>
        <Card>
          <SkeletonText lines={4} />
        </Card>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card>
        <div className="py-8 text-center">
          <p className="text-sm text-gray-500">Unable to load analytics</p>
          <button onClick={() => refetch()} className="mt-3 text-sm font-medium text-brand">
            Retry
          </button>
        </div>
      </Card>
    );
  }

  const hasActivity = data.conversations > 0;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-4">
        <StatCard
          label={`Conversations (${data.rangeDays}d)`}
          value={data.conversations.toLocaleString()}
          hint={`${data.totalConversationsAllTime.toLocaleString()} all-time`}
        />
        <StatCard label={`Messages (${data.rangeDays}d)`} value={data.messages.toLocaleString()} />
        <StatCard
          label="Avg. messages / conversation"
          value={data.avgMessagesPerConversation.toFixed(1)}
        />
        <StatCard
          label={`Tokens used (${data.rangeDays}d)`}
          value={data.totalTokens.toLocaleString()}
          hint="Prompt + completion, widget only"
        />
      </div>

      <Card>
        <CardHeader
          title="Conversations per day"
          description={`Website widget activity over the last ${data.rangeDays} days.`}
        />
        {hasActivity ? (
          <DailyBarChart daily={data.daily} />
        ) : (
          <p className="py-8 text-center text-sm text-gray-500">
            No widget conversations yet in this range.
          </p>
        )}
      </Card>
    </div>
  );
}
