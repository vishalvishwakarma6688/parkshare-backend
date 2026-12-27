const waitlistService = require('./waitlist.service');
const { asyncHandler, sendSuccess, sendCreated } = require('../../utils');

const createAlert = asyncHandler(async (req, res) => {
  const entry = await waitlistService.createWaitlistEntry(req.user.id, req.body);
  return sendCreated(res, entry, 'Waitlist alert created');
});

const listMine = asyncHandler(async (req, res) => {
  const items = await waitlistService.listMyWaitlist(req.user.id);
  return sendSuccess(res, items, 'Waitlist alerts fetched');
});

const removeAlert = asyncHandler(async (req, res) => {
  const result = await waitlistService.deleteWaitlistEntry(req.user.id, req.params.id);
  return sendSuccess(res, result, 'Waitlist alert removed');
});

module.exports = { createAlert, listMine, removeAlert };
