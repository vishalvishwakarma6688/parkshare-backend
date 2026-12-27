const { prisma } = require('../../config');
const { TICKET_STATUS } = require('../../constants');
const { notifyAdmins } = require('../../helpers');
const { generateShortCode, notFound } = require('../../utils');

const createTicket = async (userId, payload) => {
  const ticket = await prisma.supportTicket.create({
    data: {
      ticketCode: generateShortCode('TKT', 8),
      userId,
      category: payload.category,
      subject: payload.subject,
      message: payload.message,
      priority: payload.priority,
      status: TICKET_STATUS.OPEN,
    },
  });

  await notifyAdmins({
    type: 'SUPPORT_TICKET_OPENED',
    title: `Support ticket ${ticket.ticketCode} (${ticket.priority})`,
    body: ticket.subject,
    payload: { ticketId: ticket.id, category: ticket.category },
  });

  return ticket;
};

const listMyTickets = async (userId) =>
  prisma.supportTicket.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });

const getMyTicketById = async (userId, id) => {
  const ticket = await prisma.supportTicket.findUnique({ where: { id } });
  if (!ticket || ticket.userId !== userId) throw notFound('Support ticket not found');
  return ticket;
};

module.exports = { createTicket, listMyTickets, getMyTicketById };
