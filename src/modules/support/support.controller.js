const supportService = require('./support.service');
const { asyncHandler, sendSuccess, sendCreated } = require('../../utils');

const createTicket = asyncHandler(async (req, res) => {
  const ticket = await supportService.createTicket(req.user.id, req.body);
  return sendCreated(res, ticket, 'Support ticket created');
});

const listMine = asyncHandler(async (req, res) => {
  const tickets = await supportService.listMyTickets(req.user.id);
  return sendSuccess(res, tickets, 'Support tickets fetched');
});

const getOne = asyncHandler(async (req, res) => {
  const ticket = await supportService.getMyTicketById(req.user.id, req.params.id);
  return sendSuccess(res, ticket, 'Support ticket fetched');
});

module.exports = { createTicket, listMine, getOne };
