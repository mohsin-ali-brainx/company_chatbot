import { createServer } from 'http';
import { parse } from 'url';
import next from 'next';
import { Server as SocketIOServer } from 'socket.io';
import type { ServerToClientEvents, ClientToServerEvents } from './src/types/socket';

const dev = process.env.NODE_ENV !== 'production';
const hostname = process.env.HOSTNAME ?? 'localhost';
const port = parseInt(process.env.PORT ?? '3000', 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

function companyRoom(companyId: string) {
  return `company-${companyId}`;
}

async function broadcastPresence(io: SocketIOServer<ClientToServerEvents, ServerToClientEvents>, companyId: string) {
  const room = companyRoom(companyId);
  const sockets = await io.in(room).fetchSockets();
  io.to(room).emit('presence-update', { onlineCount: sockets.length });
}

app.prepare().then(() => {
  const httpServer = createServer(async (req, res) => {
    try {
      const parsedUrl = parse(req.url ?? '', true);
      await handle(req, res, parsedUrl);
    } catch (error) {
      console.error('Request handler error:', error);
      res.statusCode = 500;
      res.end('Internal Server Error');
    }
  });

  const io = new SocketIOServer<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    path: '/socket.io',
    cors: {
      origin: dev ? `http://${hostname}:${port}` : false,
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    let joinedCompanyId: string | null = null;

    socket.on('join-company', async (companyId: string) => {
      if (!companyId) return;
      joinedCompanyId = companyId;
      await socket.join(companyRoom(companyId));
      await broadcastPresence(io, companyId);
    });

    socket.on('typing-start', ({ threadId, companyId }) => {
      if (threadId && companyId) {
        socket.to(companyRoom(companyId)).emit('typing-start', { threadId });
      }
    });

    socket.on('typing-stop', ({ threadId, companyId }) => {
      if (threadId && companyId) {
        socket.to(companyRoom(companyId)).emit('typing-stop', { threadId });
      }
    });

    socket.on('disconnect', async () => {
      if (joinedCompanyId) {
        await broadcastPresence(io, joinedCompanyId);
      }
    });
  });

  global.io = io;

  httpServer.listen(port, () => {
    console.log(`> Ready on http://${hostname}:${port}`);
  });
});
