const { prisma } = require('../../config');
const { sanitizeUser } = require('../../helpers');
const { emitToBooking, emitToUser, notFound, forbidden } = require('../../utils');

const assertParticipant = async (bookingId, userId) => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { spot: { select: { hostId: true } } },
  });
  if (!booking) throw notFound('Booking not found');
  if (booking.seekerId !== userId && booking.spot.hostId !== userId) {
    throw forbidden('You are not a participant of this booking chat');
  }
  return booking;
};

const listMessages = async (bookingId, userId) => {
  await assertParticipant(bookingId, userId);

  const messages = await prisma.message.findMany({
    where: { bookingId },
    include: { sender: true },
    orderBy: { createdAt: 'asc' },
  });

  return messages.map((msg) => ({
    ...msg,
    sender: sanitizeUser(msg.sender),
  }));
};

const sendMessage = async (bookingId, senderId, body) => {
  const booking = await assertParticipant(bookingId, senderId);

  const message = await prisma.message.create({
    data: { bookingId, senderId, body },
    include: { sender: true },
  });

  const payload = {
    ...message,
    sender: sanitizeUser(message.sender),
  };

  // Broadcast live over Socket.IO to booking room + alert recipient
  emitToBooking(bookingId, 'chat:new_message', payload);
  const recipientId = booking.seekerId === senderId ? booking.spot.hostId : booking.seekerId;
  emitToUser(recipientId, 'chat:message_alert', {
    bookingId,
    bookingCode: booking.bookingCode,
    from: payload.sender,
    preview: body.slice(0, 80),
    createdAt: message.createdAt,
  });

  return payload;
};

const markMessagesRead = async (bookingId, userId) => {
  await assertParticipant(bookingId, userId);
  const now = new Date();
  const result = await prisma.message.updateMany({
    where: { bookingId, senderId: { not: userId }, readAt: null },
    data: { readAt: now },
  });

  emitToBooking(bookingId, 'chat:read_receipt', {
    bookingId,
    readBy: userId,
    count: result.count,
    readAt: now.toISOString(),
  });

  return { updatedCount: result.count };
};

const getUnreadCount = async (bookingId, userId) => {
  await assertParticipant(bookingId, userId);
  const unreadCount = await prisma.message.count({
    where: { bookingId, senderId: { not: userId }, readAt: null },
  });
  return { bookingId, unreadCount };
};

module.exports = {
  listMessages,
  sendMessage,
  markMessagesRead,
  getUnreadCount,
};
