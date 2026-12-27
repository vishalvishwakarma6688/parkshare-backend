const { prisma } = require('../config/database');
const { logger } = require('../utils/logger');
const { stringifyJsonSafe } = require('../utils/json');
const { emitToUser, emitToAdmins } = require('../utils/realtime');

/**
 * Creates an in-app notification record, emits live Socket.IO event, and logs dispatch intent.
 * Channel adapters (FCM push, SMS, WhatsApp, Email) plug in here.
 */
const sendNotification = async ({ userId, type, title, body, payload = null, tx = null }) => {
  const client = tx || prisma;
  try {
    const record = await client.notification.create({
      data: {
        userId,
        type,
        title,
        body,
        payload: payload ? stringifyJsonSafe(payload, '{}') : null,
      },
    });
    emitToUser(userId, 'notification:new', {
      ...record,
      payload,
    });
    logger.debug(`Notification queued -> user=${userId} type=${type}`);
    return record;
  } catch (err) {
    logger.error('Failed to persist notification', { userId, type, error: err.message });
    return null;
  }
};

const notifyAdmins = async ({ type, title, body, payload = null }) => {
  try {
    const admins = await prisma.user.findMany({
      where: { role: { in: ['SUPPORT', 'ADMIN', 'SUPER_ADMIN'] }, status: 'ACTIVE' },
      select: { id: true },
    });
    if (admins.length > 0) {
      await prisma.notification.createMany({
        data: admins.map((admin) => ({
          userId: admin.id,
          type,
          title,
          body,
          payload: payload ? stringifyJsonSafe(payload, '{}') : null,
        })),
      });
    }
    emitToAdmins('admin:alert', { type, title, body, payload, createdAt: new Date().toISOString() });
  } catch (err) {
    logger.error('Failed to notify admins', { type, error: err.message });
  }
};

module.exports = {
  sendNotification,
  notifyAdmins,
};
