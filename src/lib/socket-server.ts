import type { Server as SocketIOServer } from 'socket.io';
import type { ServerToClientEvents, ClientToServerEvents } from '@/types/socket';

declare global {
  var io: SocketIOServer<ClientToServerEvents, ServerToClientEvents> | undefined;
}

export function getIO() {
  return global.io;
}
