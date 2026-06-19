'use client';

import { useState } from 'react';
import { Button, Skeleton } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { ChatThread } from '@/types';

function ThreadSkeleton() {
  return (
    <div className="space-y-2 px-2">
      {Array.from({ length: 6 }).map((_, index) => (
        <Skeleton key={index} className="h-9 w-full rounded-lg" />
      ))}
    </div>
  );
}

export function ThreadList({
  threads,
  activeThreadId,
  isLoading,
  isError,
  onSelect,
  onCreate,
  onDelete,
  onRetry,
}: {
  threads: ChatThread[];
  activeThreadId: string | null;
  isLoading: boolean;
  isError?: boolean;
  onSelect: (threadId: string) => void;
  onCreate: () => void;
  onDelete: (threadId: string) => void;
  onRetry?: () => void;
}) {
  const [deletingId, setDeletingId] = useState<string | null>(null);

  return (
    <aside className="flex w-72 flex-col border-r border-border bg-white">
      <div className="border-b border-border p-4">
        <Button className="w-full" onClick={onCreate}>
          + New chat
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {isLoading ? (
          <ThreadSkeleton />
        ) : isError ? (
          <div className="px-3 py-4 text-center">
            <p className="text-sm text-gray-500">Unable to load conversations</p>
            {onRetry ? (
              <Button variant="ghost" size="sm" className="mt-2" onClick={onRetry}>
                Retry
              </Button>
            ) : null}
          </div>
        ) : threads.length === 0 ? (
          <p className="px-3 py-2 text-sm text-gray-500">No conversations yet</p>
        ) : (
          <ul className="space-y-1">
            {threads.map((thread) => {
              const active = thread.id === activeThreadId;
              return (
                <li key={thread.id}>
                  <div
                    className={cn(
                      'group flex items-center gap-2 rounded-lg px-3 py-2',
                      active ? 'bg-brand-light text-brand' : 'hover:bg-surface-muted'
                    )}
                  >
                    <button
                      type="button"
                      className="min-w-0 flex-1 truncate text-left text-sm font-medium"
                      onClick={() => onSelect(thread.id)}
                    >
                      {thread.title}
                    </button>
                    <button
                      type="button"
                      className="hidden text-xs text-gray-400 hover:text-danger group-hover:block"
                      disabled={deletingId === thread.id}
                      onClick={async () => {
                        setDeletingId(thread.id);
                        await onDelete(thread.id);
                        setDeletingId(null);
                      }}
                    >
                      ✕
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
