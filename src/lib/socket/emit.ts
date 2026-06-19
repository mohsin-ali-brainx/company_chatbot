import { getIO } from '@/lib/socket-server';

function companyRoom(companyId: string) {
  return `company-${companyId}`;
}

export async function emitPresenceUpdate(companyId: string) {
  const io = getIO();
  if (!io) return;

  const room = companyRoom(companyId);
  const sockets = await io.in(room).fetchSockets();
  io.to(room).emit('presence-update', { onlineCount: sockets.length });
}

export function emitThreadCreated(companyId: string, threadId: string) {
  getIO()?.to(companyRoom(companyId)).emit('thread-created', { threadId });
}

export function emitThreadUpdated(companyId: string, threadId: string) {
  getIO()?.to(companyRoom(companyId)).emit('thread-updated', { threadId });
}

export function emitThreadDeleted(companyId: string, threadId: string) {
  getIO()?.to(companyRoom(companyId)).emit('thread-deleted', { threadId });
}

export function emitMessageCreated(companyId: string, threadId: string, messageId: string) {
  getIO()
    ?.to(companyRoom(companyId))
    .emit('message-created', { threadId, messageId });
}
