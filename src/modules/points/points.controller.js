const pointsService = require('./points.service');
const { asyncHandler, sendSuccess } = require('../../utils');

const getMe = asyncHandler(async (req, res) => {
  const data = await pointsService.getMyPoints(req.user.id);
  return sendSuccess(res, data, 'Loyalty points fetched');
});

const adminAdjust = asyncHandler(async (req, res) => {
  const entry = await pointsService.adminAdjustPoints(req.user.id, req.body, req.ip);
  return sendSuccess(res, entry, 'User points updated');
});

module.exports = { getMe, adminAdjust };
