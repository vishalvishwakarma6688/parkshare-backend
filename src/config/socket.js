const { Server } = require('socket.io');
const { prisma } = require('./database');
const { buildCorsOptions } = require('./cors');
const { ADMIN_ROLES, USER_STATUS } = require('../constants');
const { verifyAccessToken } = require('../helpers/jwt.helper');
const { setIo, emitToBooking, emitToUser } = require('../utils/realtime');
const { logger } = require('../utils/logger');
const { sanitizeUser } = require('../helpers/sanitize.helper');

const extractSocketToken = (socket) => {
  const authToken = socket.handshake.auth?.token;
  if (authToken) return String(authToken).replace(/^Bearer\s+/i, '').trim();

  const header = socket.handshake.headers?.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return null;
};

const assertBookingParticipant = async (bookingId, userId) => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { spot: { select: { hostId: true } } },
  });
  if (!booking) return null;
  if (booking.seekerId !== userId && booking.spot.hostId !== userId) return null;
  return booking;
};

const authenticateSocket = async (socket, next) => {
  try {
    const token = extractSocketToken(socket);
    if (!token) {
      return next(new Error('Authentication token required'));
    }

    const decoded = verifyAccessToken(token);
    if (decoded.type !== 'access' || !decoded.sub) {
      return next(new Error('Invalid access token'));
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: { id: true, name: true, role: true, trustLevel: true, status: true, photoUrl: true },
    });

    if (!user || user.status !== USER_STATUS.ACTIVE) {
      return next(new Error('Account inactive or unavailable'));
    }

    // Attach verified user context onto socket
    // eslint-disable-next-line no-param-reassign
    socket.user = user;
    return next();
  } catch {
    return next(new Error('Invalid or expired access token'));
  }
};

const registerBookingChatHandlers = (io, socket) => {
  const userId = socket.user.id;

  socket.on('booking:join', async ({ bookingId } = {}, ack) => {
    try {
      if (!bookingId) throw new Error('bookingId is required');
      const booking = await assertBookingParticipant(bookingId, userId);
      if (!booking) throw new Error('Not authorized to join this booking room');

      await socket.join(`booking:${bookingId}`);
      logger.debug(`WS joined room=booking:${bookingId} user=${userId}`);
      if (typeof ack === 'function') ack({ ok: true, room: `booking:${bookingId}` });
    } catch (err) {
      if (typeof ack === 'function') ack({ ok: false, error: err.message });
    }
  });

  socket.on('booking:leave', async ({ bookingId } = {}) => {
    if (!bookingId) return;
    await socket.leave(`booking:${bookingId}`);
  });

  socket.on('chat:send', async ({ bookingId, body } = {}, ack) => {
    try {
      const trimmed = String(body || '').trim();
      if (!bookingId || !trimmed) throw new Error('bookingId and non-empty body are required');
      if (trimmed.length > 1000) throw new Error('Message exceeds 1000 character limit');

      const booking = await assertBookingParticipant(bookingId, userId);
      if (!booking) throw new Error('Not authorized to message in this booking');

      const message = await prisma.message.create({
        data: { bookingId, senderId: userId, body: trimmed },
        include: { sender: true },
      });

      const payload = {
        ...message,
        sender: sanitizeUser(message.sender),
      };

      io.to(`booking:${bookingId}`).emit('chat:new_message', payload);

      // Push live notification event to the other participant even if not in room
      const recipientId = booking.seekerId === userId ? booking.spot.hostId : booking.seekerId;
      emitToUser(recipientId, 'chat:message_alert', {
        bookingId,
        bookingCode: booking.bookingCode,
        from: sanitizeUser(message.sender),
        preview: trimmed.slice(0, 80),
        createdAt: message.createdAt,
      });

      if (typeof ack === 'function') ack({ ok: true, message: payload });
    } catch (err) {
      logger.warn(`WS chat:send failed: ${err.message}`, { userId, bookingId });
      if (typeof ack === 'function') ack({ ok: false, error: err.message });
    }
  });

  socket.on('chat:typing', ({ bookingId, isTyping } = {}) => {
    if (!bookingId) return;
    socket.to(`booking:${bookingId}`).emit('chat:typing', {
      bookingId,
      userId,
      name: socket.user.name,
      isTyping: Boolean(isTyping),
    });
  });

  socket.on('chat:read', async ({ bookingId } = {}, ack) => {
    try {
      if (!bookingId) throw new Error('bookingId is required');
      const booking = await assertBookingParticipant(bookingId, userId);
      if (!booking) throw new Error('Not authorized');

      const result = await prisma.message.updateMany({
        where: { bookingId, senderId: { not: userId }, readAt: null },
        data: { readAt: new Date() },
      });

      emitToBooking(bookingId, 'chat:read_receipt', {
        bookingId,
        readBy: userId,
        count: result.count,
        readAt: new Date().toISOString(),
      });

      if (typeof ack === 'function') ack({ ok: true, count: result.count });
    } catch (err) {
      if (typeof ack === 'function') ack({ ok: false, error: err.message });
    }
  });
};

const initSocketServer = (httpServer) => {
  const io = new Server(httpServer, {
    cors: buildCorsOptions(),
    pingTimeout: 20000,
    pingInterval: 25000,
  });

  io.use(authenticateSocket);

  io.on('connection', (socket) => {
    const userId = socket.user.id;
    socket.join(`user:${userId}`);

    if (ADMIN_ROLES.includes(socket.user.role)) {
      socket.join('admins');
    }

    logger.info(`WS connected: user=${userId} role=${socket.user.role} socketId=${socket.id}`);

    socket.emit('connected', {
      socketId: socket.id,
      userId,
      serverTime: new Date().toISOString(),
    });

    registerBookingChatHandlers(io, socket);

    socket.on('disconnect', (reason) => {
      logger.info(`WS disconnected: user=${userId} socketId=${socket.id} reason=${reason}`);
    });
  });

  setIo(io);
  logger.info('Socket.IO real-time server initialized');
  return io;
};

module.exports = {
  initSocketServer,
};
