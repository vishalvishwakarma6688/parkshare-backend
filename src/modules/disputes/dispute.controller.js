const disputeService = require('./dispute.service');
const { asyncHandler, sendSuccess, sendCreated } = require('../../utils');

const createDispute = asyncHandler(async (req, res) => {
  const dispute = await disputeService.createDispute({
    bookingId: req.params.id,
    raisedBy: req.user.id,
    reason: req.body.reason,
    description: req.body.description,
    evidence: req.body.evidence,
    ipAddress: req.ip,
  });
  return sendCreated(res, dispute, 'Dispute opened; payout placed on hold pending review');
});

const getMyDisputes = asyncHandler(async (req, res) => {
  const disputes = await disputeService.listMyDisputes(req.user.id);
  return sendSuccess(res, disputes, 'Disputes fetched');
});

module.exports = {
  createDispute,
  getMyDisputes,
};
