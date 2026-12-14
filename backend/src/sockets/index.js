const { Server } = require('socket.io');
const env = require('../config/env');
const prisma = require('../config/prisma');
const realtime = require('../services/realtime');
const chat = require('../services/chat.service');
const { verifyAccessToken } = require('../middleware/auth');
const { getMembership } = require('../middleware/workspaceAccess');

const initSockets = (httpServer) => {
  const io = new Server(httpServer, {
    cors: { origin: env.CORS_ORIGINS, credentials: true },
    maxHttpBufferSize: 64 * 1024,
  });

  // Every connection must present a valid access token
  io.use(async (socket, next) => {
    try {
      const payload = verifyAccessToken(socket.handshake.auth?.token);
      const user = await prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, name: true, isBlocked: true } });
      if (!user || user.isBlocked) return next(new Error('UNAUTHORIZED'));
      socket.data.user = user;
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket) => {
    const { user } = socket.data;
    socket.join(`user:${user.id}`);

    // Workspace rooms are only joined after a membership check
    socket.on('workspace:join', async (workspaceId, ack) => {
      try {
        if (typeof workspaceId !== 'string') throw new Error('Invalid workspace');
        const m = await getMembership(workspaceId, user.id);
        if (!m) throw new Error('Not a member of this workspace');
        socket.join(`ws:${workspaceId}`);
        ack?.({ ok: true });
      } catch (e) { ack?.({ ok: false, error: e.message }); }
    });
    socket.on('workspace:leave', (workspaceId) => { if (typeof workspaceId === 'string') socket.leave(`ws:${workspaceId}`); });

    socket.on('chat:send', async ({ workspaceId, body } = {}, ack) => {
      try {
        const text = typeof body === 'string' ? body.trim() : '';
        if (!text || text.length > 4000) throw new Error('Message must be 1–4000 characters');
        const m = await getMembership(workspaceId, user.id);
        if (!m) throw new Error('Not a member of this workspace');
        const msg = await chat.send(workspaceId, user.id, text);
        ack?.({ ok: true, message: msg });
      } catch (e) { ack?.({ ok: false, error: e.message }); }
    });

    socket.on('chat:typing', async ({ workspaceId } = {}) => {
      if (typeof workspaceId === 'string' && socket.rooms.has(`ws:${workspaceId}`)) {
        socket.to(`ws:${workspaceId}`).emit('chat:typing', { workspaceId, user: { id: user.id, name: user.name } });
      }
    });
  });

  realtime.setIO(io);
  return io;
};

module.exports = initSockets;
