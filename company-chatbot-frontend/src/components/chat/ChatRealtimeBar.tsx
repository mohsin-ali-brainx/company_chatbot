'use client';

export function ChatRealtimeBar({
  onlineCount,
  isRemoteTyping,
  threadTokenTotal,
}: {
  onlineCount: number;
  isRemoteTyping: boolean;
  threadTokenTotal?: number;
}) {
  return (
    <div className="flex items-center justify-between border-b border-border bg-white px-4 py-2 text-xs text-gray-500">
      <div className="flex items-center gap-4">
        <span>
          {onlineCount} active {onlineCount === 1 ? 'session' : 'sessions'}
        </span>
        {threadTokenTotal && threadTokenTotal > 0 ? (
          <span>{threadTokenTotal.toLocaleString()} tokens in this thread</span>
        ) : null}
      </div>
      <span className={isRemoteTyping ? 'text-brand' : 'invisible'}>Typing in another tab...</span>
    </div>
  );
}
