export interface ServerToClientEvents {
  'typing-start': (payload: { threadId: string }) => void;
  'typing-stop': (payload: { threadId: string }) => void;
  'thread-created': (payload: { threadId: string }) => void;
  'thread-updated': (payload: { threadId: string }) => void;
  'thread-deleted': (payload: { threadId: string }) => void;
  'message-created': (payload: { threadId: string; messageId: string }) => void;
  'presence-update': (payload: { onlineCount: number }) => void;
}

export interface ClientToServerEvents {
  'join-company': (companyId: string) => void;
  'typing-start': (payload: { threadId: string; companyId: string }) => void;
  'typing-stop': (payload: { threadId: string; companyId: string }) => void;
}
