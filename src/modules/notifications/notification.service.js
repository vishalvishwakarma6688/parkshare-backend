const { prisma } = require('../../config');
const { parsePagination, buildPaginationMeta } = require('../../helpers');
const { parseJsonSafe, notFound } = require('../../utils');

const listNotifications = async (userId, query) => {
  const { page, limit, skip } = parsePagination(query);
  const where = {
    userId,
    ...(query.unreadOnly === 'true' && { readAt: null }),
  };

  const [items, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);

  return {
    items: items.map((n) => ({ ...n, payload: parseJsonSafe(n.payload, null) })),
    pagination: buildPaginationMeta({ total, page, limit }),
    unreadCount,
  };
};

const markAsRead = async (userId, notificationId) => {
  const existing = await prisma.notification.findUnique({ where: { id: notificationId } });
  if (!existing || existing.userId !== userId) {
    throw notFound('Notification not found');
  }

  return prisma.notification.update({
    where: { id: notificationId },
    data: { readAt: existing.readAt || new Date() },
  });
};

const markAllAsRead = async (userId) => {
  const result = await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
  return { updatedCount: result.count };
};

module.exports = {
  listNotifications,
  markAsRead,
  markAllAsRead,
};
