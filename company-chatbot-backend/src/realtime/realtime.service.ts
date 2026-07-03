import { Injectable } from '@nestjs/common';
import { Server } from 'socket.io';
import {
  ClientToServerEvents,
  ServerToClientEvents,
  companyRoom,
} from './socket-events';

type IoServer = Server<ClientToServerEvents, ServerToClientEvents>;

// Replaces src/lib/socket/emit.ts + the global.io pattern. The gateway binds the
// live Server instance in afterInit; feature services inject this and call the
// emit helpers. Methods no-op safely until bound.
@Injectable()
export class RealtimeService {
  private server: IoServer | null = null;

  bind(server: IoServer): void {
    this.server = server;
  }

  async emitPresenceUpdate(companyId: string): Promise<void> {
    if (!this.server) return;
    const room = companyRoom(companyId);
    const sockets = await this.server.in(room).fetchSockets();
    this.server.to(room).emit('presence-update', { onlineCount: sockets.length });
  }

  emitThreadCreated(companyId: string, threadId: string): void {
    this.server?.to(companyRoom(companyId)).emit('thread-created', { threadId });
  }

  emitThreadUpdated(companyId: string, threadId: string): void {
    this.server?.to(companyRoom(companyId)).emit('thread-updated', { threadId });
  }

  emitThreadDeleted(companyId: string, threadId: string): void {
    this.server?.to(companyRoom(companyId)).emit('thread-deleted', { threadId });
  }

  emitMessageCreated(companyId: string, threadId: string, messageId: string): void {
    this.server?.to(companyRoom(companyId)).emit('message-created', { threadId, messageId });
  }
}