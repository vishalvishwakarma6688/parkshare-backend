const adminService = require('./admin.service');
const { asyncHandler, sendSuccess, sendPaginated } = require('../../utils');

const getDashboard = asyncHandler(async (_req, res) => {
  const metrics = await adminService.getDashboardMetrics();
  return sendSuccess(res, metrics, 'Dashboard metrics fetched');
});

const listPendingListings = asyncHandler(async (req, res) => {
  const { items, pagination } = await adminService.listPendingListings(req.query);
  return sendPaginated(res, items, pagination, 'Pending listings fetched');
});

const listAllListings = asyncHandler(async (req, res) => {
  const { items, pagination } = await adminService.listAllListings(req.query);
  return sendPaginated(res, items, pagination, 'All listings fetched');
});

const updateListingStatus = asyncHandler(async (req, res) => {
  const spot = await adminService.updateListingStatus(req.params.id, req.user.id, req.body, req.ip);
  return sendSuccess(res, spot, 'Listing status updated');
});

const approveListing = asyncHandler(async (req, res) => {
  const spot = await adminService.approveListing(req.params.id, req.user.id, req.ip);
  return sendSuccess(res, spot, 'Listing approved and activated');
});

const rejectListing = asyncHandler(async (req, res) => {
  const spot = await adminService.rejectListing(req.params.id, req.user.id, req.body.reason, req.ip);
  return sendSuccess(res, spot, 'Listing rejected');
});

const listPendingKyc = asyncHandler(async (req, res) => {
  const { items, pagination } = await adminService.listPendingKyc(req.query);
  return sendPaginated(res, items, pagination, 'Pending KYC records fetched');
});

const approveKyc = asyncHandler(async (req, res) => {
  const record = await adminService.approveKyc(req.params.id, req.user.id, req.ip);
  return sendSuccess(res, record, 'KYC approved');
});

const rejectKyc = asyncHandler(async (req, res) => {
  const record = await adminService.rejectKyc(req.params.id, req.user.id, req.body.note, req.ip);
  return sendSuccess(res, record, 'KYC rejected');
});

const listBookings = asyncHandler(async (req, res) => {
  const { items, pagination } = await adminService.listBookings(req.query);
  return sendPaginated(res, items, pagination, 'Bookings fetched');
});

const listPayouts = asyncHandler(async (req, res) => {
  const { items, pagination } = await adminService.listPayouts(req.query);
  return sendPaginated(res, items, pagination, 'Payouts fetched');
});

const processPayout = asyncHandler(async (req, res) => {
  const payout = await adminService.processPayout(req.params.id, req.user.id, req.body, req.ip);
  return sendSuccess(res, payout, 'Payout updated');
});

const listDisputes = asyncHandler(async (req, res) => {
  const { items, pagination } = await adminService.listDisputes(req.query);
  return sendPaginated(res, items, pagination, 'Disputes fetched');
});

const resolveDispute = asyncHandler(async (req, res) => {
  const dispute = await adminService.resolveDispute(req.params.id, req.user.id, req.body, req.ip);
  return sendSuccess(res, dispute, 'Dispute updated');
});

const listUsers = asyncHandler(async (req, res) => {
  const { items, pagination } = await adminService.listUsers(req.query);
  return sendPaginated(res, items, pagination, 'Users fetched');
});

const updateUserStatus = asyncHandler(async (req, res) => {
  const user = await adminService.updateUserStatus(req.params.id, req.user.id, req.body, req.ip);
  return sendSuccess(res, user, 'User status updated');
});

const listAuditLogs = asyncHandler(async (req, res) => {
  const { items, pagination } = await adminService.listAuditLogs(req.query);
  return sendPaginated(res, items, pagination, 'Audit logs fetched');
});

const getConfigs = asyncHandler(async (_req, res) => {
  const configs = await adminService.getPlatformConfigs();
  return sendSuccess(res, configs, 'Platform configs fetched');
});

const updateConfig = asyncHandler(async (req, res) => {
  const updated = await adminService.updatePlatformConfig(req.params.key, req.user.id, req.body, req.ip);
  return sendSuccess(res, updated, 'Platform config updated');
});

const listSupportTickets = asyncHandler(async (req, res) => {
  const { items, pagination } = await adminService.listSupportTickets(req.query);
  return sendPaginated(res, items, pagination, 'Support tickets fetched');
});

const updateSupportTicket = asyncHandler(async (req, res) => {
  const ticket = await adminService.updateSupportTicket(req.params.id, req.user.id, req.body, req.ip);
  return sendSuccess(res, ticket, 'Support ticket updated');
});

const listFlaggedReviews = asyncHandler(async (_req, res) => {
  const reviews = await adminService.listFlaggedReviews();
  return sendSuccess(res, reviews, 'Flagged reviews fetched');
});

const moderateReview = asyncHandler(async (req, res) => {
  const result = await adminService.moderateReview(req.params.id, req.user.id, req.body.action, req.ip);
  return sendSuccess(res, result, 'Review moderated');
});

const createFaq = asyncHandler(async (req, res) => {
  const faq = await adminService.createFaq(req.body);
  return sendSuccess(res, faq, 'FAQ created');
});

const deleteFaq = asyncHandler(async (req, res) => {
  const result = await adminService.deleteFaq(req.params.id);
  return sendSuccess(res, result, 'FAQ deleted');
});

const listInsuranceClaims = asyncHandler(async (req, res) => {
  const claims = await adminService.listInsuranceClaims(req.query);
  return sendSuccess(res, claims, 'Insurance claims fetched');
});

const updateInsuranceClaim = asyncHandler(async (req, res) => {
  const claim = await adminService.updateInsuranceClaim(req.params.id, req.user.id, req.body, req.ip);
  return sendSuccess(res, claim, 'Insurance claim updated');
});

const listReferrals = asyncHandler(async (_req, res) => {
  const data = await adminService.listReferrals();
  return sendSuccess(res, data, 'Referrals fetched');
});

module.exports = {
  getDashboard,
  listPendingListings,
  listAllListings,
  updateListingStatus,
  approveListing,
  rejectListing,
  listPendingKyc,
  approveKyc,
  rejectKyc,
  listBookings,
  listPayouts,
  processPayout,
  listDisputes,
  resolveDispute,
  listUsers,
  updateUserStatus,
  listAuditLogs,
  getConfigs,
  updateConfig,
  listSupportTickets,
  updateSupportTicket,
  listFlaggedReviews,
  moderateReview,
  createFaq,
  deleteFaq,
  listInsuranceClaims,
  updateInsuranceClaim,
  listReferrals,
};
