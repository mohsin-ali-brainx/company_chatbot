import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Toast, Skeleton } from '@/components/ui';
import { useChatStream } from '@/hooks/useChatStream';
import { useCompanyRealtime } from '@/hooks/useCompanyRealtime';
import type { ChatMessage } from '@/types';
import {
  useCreateThreadMutation,
  useDeleteThreadMutation,
  useGetMeQuery,
  useGetThreadQuery,
  useGetThreadsQuery,
} from '@/store/api';
import { ChatComposer } from './ChatComposer';
import { ChatRealtimeBar } from './ChatRealtimeBar';
import { MessageList } from './MessageList';
import { ThreadList } from './ThreadList';

export function ChatWorkspace() {
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [localMessages, setLocalMessages] = useState<ChatMessage[]>([]);
  const [streamingContent, setStreamingContent] = useState('');
  const [error, setError] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const streamBufferRef = useRef('');
  const activeThreadIdRef = useRef<string | null>(null);

  const { data: me } = useGetMeQuery();
  const { data: threadsData, isLoading: threadsLoading, isError: threadsError, refetch: refetchThreads } = useGetThreadsQuery();
  const { data: threadData, isFetching: threadFetching, refetch: refetchThread } = useGetThreadQuery(
    activeThreadId ?? '',
    { skip: !activeThreadId }
  );
  const [createThread] = useCreateThreadMutation();
  const [deleteThread] = useDeleteThreadMutation();
  const { sendMessage, stop, isStreaming } = useChatStream();

  const threads = useMemo(() => threadsData?.threads ?? [], [threadsData?.threads]);
  const companyId = me?.user.companyId;
  activeThreadIdRef.current = activeThreadId;

  const threadTokenTotal = useMemo(
    () =>
      localMessages.reduce(
        (total, message) => total + message.promptTokens + message.completionTokens,
        0
      ),
    [localMessages]
  );

  const handleThreadDeleted = useCallback((threadId: string) => {
    if (activeThreadIdRef.current === threadId) {
      setActiveThreadId(null);
      setLocalMessages([]);
      setStreamingContent('');
      streamBufferRef.current = '';
    }
  }, []);

  // F3: refetchThreads/refetchThread are stable RTK Query function identities,
  // but they still get re-captured on every render. Wrap them in useCallback
  // with an empty dep array so useCompanyRealtime's effect doesn't see a new
  // callback identity on every streamed token (which was causing socket
  // disconnect/reconnect storms during streaming).
  const handleThreadsChange = useCallback(() => {
    void refetchThreads();
  }, [refetchThreads]);

  const handleThreadMessagesChange = useCallback(() => {
    void refetchThread();
  }, [refetchThread]);

  const { onlineCount, isRemoteTyping, emitTyping, clearTyping } = useCompanyRealtime({
    companyId,
    activeThreadId,
    isStreaming,
    onThreadsChange: handleThreadsChange,
    onThreadMessagesChange: handleThreadMessagesChange,
    onThreadDeleted: handleThreadDeleted,
  });

  useEffect(() => {
    if (!activeThreadId && threads.length > 0) {
      setActiveThreadId(threads[0].id);
    }
  }, [activeThreadId, threads]);

  useEffect(() => {
    if (threadData?.messages) {
      setLocalMessages(threadData.messages);
      setStreamingContent('');
      streamBufferRef.current = '';
    }
  }, [threadData?.messages, activeThreadId]);

  useEffect(() => {
    // Smooth-scroll fights itself when re-triggered on every streamed token;
    // fall back to an instant scroll while actively streaming.
    bottomRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
  }, [localMessages, streamingContent, isStreaming]);

  async function handleCreateThread() {
    setError('');
    try {
      const result = await createThread({}).unwrap();
      setActiveThreadId(result.thread.id);
      setLocalMessages([]);
      setStreamingContent('');
      streamBufferRef.current = '';
    } catch {
      setError('Unable to create a new chat');
    }
  }

  async function handleDeleteThread(threadId: string) {
    setError('');
    try {
      await deleteThread(threadId).unwrap();
      if (activeThreadId === threadId) {
        const remaining = threads.filter((thread) => thread.id !== threadId);
        setActiveThreadId(remaining[0]?.id ?? null);
        setLocalMessages([]);
        setStreamingContent('');
        streamBufferRef.current = '';
      }
    } catch {
      setError('Unable to delete thread');
    }
  }

  function handleSend(message: string) {
    if (!activeThreadId) return;
    setError('');
    streamBufferRef.current = '';
    clearTyping();

    const optimisticUserMessage: ChatMessage = {
      id: `temp-user-${Date.now()}`,
      threadId: activeThreadId,
      role: 'user',
      content: message,
      promptTokens: 0,
      completionTokens: 0,
      createdAt: new Date().toISOString(),
    };

    setLocalMessages((current) => [...current, optimisticUserMessage]);
    setStreamingContent('');

    sendMessage(activeThreadId, message, {
      onToken: (content) => {
        streamBufferRef.current += content;
        setStreamingContent(streamBufferRef.current);
      },
      onDone: ({ messageId, usage }) => {
        const assistantContent = streamBufferRef.current;
        setLocalMessages((current) => [
          ...current,
          {
            id: messageId,
            threadId: activeThreadId,
            role: 'assistant',
            content: assistantContent,
            promptTokens: usage.promptTokens,
            completionTokens: usage.completionTokens,
            createdAt: new Date().toISOString(),
          },
        ]);
        setStreamingContent('');
        streamBufferRef.current = '';
        void refetchThreads();
        void refetchThread();
      },
      onError: (messageText) => {
        setError(messageText);
        setStreamingContent('');
        streamBufferRef.current = '';
      },
    });
  }

  return (
    <div className="flex min-h-0 flex-1">
      <ThreadList
        threads={threads}
        activeThreadId={activeThreadId}
        isLoading={threadsLoading}
        isError={threadsError}
        onSelect={setActiveThreadId}
        onCreate={handleCreateThread}
        onDelete={handleDeleteThread}
        onRetry={() => void refetchThreads()}
      />

      <div className="flex min-w-0 flex-1 flex-col bg-surface-muted">
        <ChatRealtimeBar
          onlineCount={onlineCount}
          isRemoteTyping={isRemoteTyping}
          threadTokenTotal={threadTokenTotal}
        />

        {error ? (
          <div className="px-4 pt-4">
            <Toast message={error} variant="error" />
          </div>
        ) : null}

        <div className="flex-1 overflow-y-auto">
          {threadFetching && localMessages.length === 0 ? (
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
              <div className="flex justify-end">
                <Skeleton className="h-12 w-2/3 rounded-2xl" />
              </div>
              <div className="flex justify-start">
                <Skeleton className="h-20 w-3/4 rounded-2xl" />
              </div>
              <div className="flex justify-end">
                <Skeleton className="h-10 w-1/2 rounded-2xl" />
              </div>
            </div>
          ) : (
            <MessageList
              messages={localMessages}
              streamingContent={streamingContent}
              isStreaming={isStreaming}
            />
          )}
          <div ref={bottomRef} />
        </div>

        <ChatComposer
          disabled={!activeThreadId}
          isStreaming={isStreaming}
          onSend={handleSend}
          onStop={stop}
          onTyping={emitTyping}
        />
      </div>
    </div>
  );
}
