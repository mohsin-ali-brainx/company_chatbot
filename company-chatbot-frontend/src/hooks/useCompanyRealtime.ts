import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { SOCKET_URL } from '@/config/env';
import { getAuthToken } from '@/lib/auth/token';
import type { ClientToServerEvents, ServerToClientEvents } from '@/types/socket';

type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

type UseCompanyRealtimeOptions = {
  companyId?: string;
  activeThreadId?: string | null;
  isStreaming: boolean;
  onThreadsChange: () => void;
  onThreadMessagesChange: (threadId: string) => void;
  onThreadDeleted: (threadId: string) => void;
};

export function useCompanyRealtime({
  companyId,
  activeThreadId,
  isStreaming,
  onThreadsChange,
  onThreadMessagesChange,
  onThreadDeleted,
}: UseCompanyRealtimeOptions) {
  const socketRef = useRef<AppSocket | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isStreamingRef = useRef(isStreaming);
  const activeThreadIdRef = useRef(activeThreadId);

  const [onlineCount, setOnlineCount] = useState(1);
  const [remoteTypingThreadId, setRemoteTypingThreadId] = useState<string | null>(null);

  isStreamingRef.current = isStreaming;
  activeThreadIdRef.current = activeThreadId;

  useEffect(() => {
    if (!companyId) return;

    // Connect to the NestJS Socket.IO origin; auth is a Bearer token in the
    // handshake (was withCredentials cookie).
    const socket: AppSocket = io(SOCKET_URL, {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      auth: { token: getAuthToken() },
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('join-company', companyId);
    });
    socket.on('presence-update', ({ onlineCount: count }) => {
      setOnlineCount(Math.max(count, 1));
    });
    socket.on('typing-start', ({ threadId }) => {
      setRemoteTypingThreadId(threadId);
    });
    socket.on('typing-stop', ({ threadId }) => {
      setRemoteTypingThreadId((current) => (current === threadId ? null : current));
    });
    socket.on('thread-created', () => {
      onThreadsChange();
    });
    socket.on('thread-updated', () => {
      onThreadsChange();
    });
    socket.on('thread-deleted', ({ threadId }) => {
      onThreadsChange();
      onThreadDeleted(threadId);
    });
    socket.on('message-created', ({ threadId }) => {
      onThreadsChange();
      if (threadId === activeThreadIdRef.current && !isStreamingRef.current) {
        onThreadMessagesChange(threadId);
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [companyId, onThreadDeleted, onThreadMessagesChange, onThreadsChange]);

  const clearTyping = useCallback(() => {
    if (!socketRef.current || !companyId || !activeThreadId) return;
    socketRef.current.emit('typing-stop', { threadId: activeThreadId, companyId });
  }, [activeThreadId, companyId]);

  const emitTyping = useCallback(() => {
    if (!socketRef.current || !companyId || !activeThreadId) return;
    socketRef.current.emit('typing-start', { threadId: activeThreadId, companyId });
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      clearTyping();
    }, 1200);
  }, [activeThreadId, clearTyping, companyId]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      clearTyping();
    };
  }, [activeThreadId, clearTyping]);

  const isRemoteTyping = Boolean(activeThreadId && remoteTypingThreadId === activeThreadId);

  return { onlineCount, isRemoteTyping, emitTyping, clearTyping };
}