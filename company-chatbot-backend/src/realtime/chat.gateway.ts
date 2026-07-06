import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import type { Env } from '../config/env.validation';
import type { JwtPayload } from '../common/types/jwt-payload';
import { RealtimeService } from './realtime.service';
import { companyRoom } from './socket-events';

// Per-socket state lives on socket.data (the gateway is a singleton).
interface SocketData {
  user?: JwtPayload;
  companyId?: string;
}

// Only the dashboard SPA opens a socket (the widget has no realtime feature),
// so CORS is scoped to SPA_ORIGIN rather than reflecting any origin. The origin
// check is a function (evaluated per-connection, reading process.env at call
// time) rather than a static decorator-time value, since this decorator runs
// during module import — before @nestjs/config has loaded .env into process.env.
@WebSocketGateway({
  path: '/socket.io',
  cors: {
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      const spaOrigin = process.env.SPA_ORIGIN || 'http://localhost:5173';
      callback(null, !origin || origin === spaOrigin);
    },
    credentials: false,
  },
})
export class ChatGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer()
  private server!: Server;

  constructor(
    private readonly realtime: RealtimeService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  afterInit(server: Server) {
    // CORS is configured on the adapter (main.ts); binding hands the live server
    // to the emit service so HTTP controllers can push events.
    this.realtime.bind(server);
  }

  // Bearer handshake auth: verify the token BEFORE accepting the connection, then
  // auto-join the company room derived from the token (never trust a client id).
  async handleConnection(socket: Socket) {
    try {
      const token = socket.handshake.auth?.token as string | undefined;
      if (!token) {
        socket.disconnect(true);
        return;
      }
      const payload = this.jwt.verify<JwtPayload>(token);
      const data = socket.data as SocketData;
      data.user = payload;
      data.companyId = payload.companyId;
      await socket.join(companyRoom(payload.companyId));
      await this.realtime.emitPresenceUpdate(payload.companyId);
    } catch {
      socket.disconnect(true);
    }
  }

  async handleDisconnect(socket: Socket) {
    const { companyId } = socket.data as SocketData;
    if (companyId) {
      await this.realtime.emitPresenceUpdate(companyId);
    }
  }

  // Kept for API compatibility with the existing client. The room is already
  // joined from the token; this just re-broadcasts presence idempotently.
  @SubscribeMessage('join-company')
  async onJoinCompany(socket: Socket, _companyId: string) {
    const { companyId } = socket.data as SocketData;
    if (companyId) {
      await socket.join(companyRoom(companyId));
      await this.realtime.emitPresenceUpdate(companyId);
    }
  }

  @SubscribeMessage('typing-start')
  onTypingStart(socket: Socket, @MessageBody() body: { threadId: string }) {
    const { companyId } = socket.data as SocketData;
    if (companyId && body?.threadId) {
      socket
        .to(companyRoom(companyId))
        .emit('typing-start', { threadId: body.threadId });
    }
  }

  @SubscribeMessage('typing-stop')
  onTypingStop(socket: Socket, @MessageBody() body: { threadId: string }) {
    const { companyId } = socket.data as SocketData;
    if (companyId && body?.threadId) {
      socket
        .to(companyRoom(companyId))
        .emit('typing-stop', { threadId: body.threadId });
    }
  }
}
