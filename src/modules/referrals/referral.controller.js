const referralService = require('./referral.service');
const { asyncHandler, sendSuccess, sendCreated } = require('../../utils');

const getMe = asyncHandler(async (req, res) => {
  const info = await referralService.getMyReferralInfo(req.user.id);
  return sendSuccess(res, info, 'Referral details fetched');
});

const applyCode = asyncHandler(async (req, res) => {
  const referral = await referralService.applyReferralCode(req.user.id, req.body.referralCode);
  return sendCreated(res, referral, 'Referral code applied');
});

const getHostBadges = asyncHandler(async (req, res) => {
  const data = await referralService.getHostBadges(req.params.hostId);
  return sendSuccess(res, data, 'Host badges fetched');
});

module.exports = { getMe, applyCode, getHostBadges };
