const express = require('express');
const { authenticate, authorize, validate } = require('../../middlewares');
const { ADMIN_ROLES } = require('../../constants');
const {
  listingIdParamSchema,
  rejectListingSchema,
  rejectKycSchema,
  resolveDisputeSchema,
  processPayoutSchema,
  updateUserStatusSchema,
  updateConfigSchema,
  updateTicketSchema,
  moderateReviewSchema,
  createFaqSchema,
  updateClaimSchema,
  updateListingStatusSchema,
} = require('./admin.validator');
const adminController = require('./admin.controller');
const couponController = require('../coupons/coupon.controller');
const {
  couponIdParamSchema,
  createCouponSchema,
  updateCouponSchema,
} = require('../coupons/coupon.validator');
const pointsController = require('../points/points.controller');
const { adjustPointsSchema } = require('../points/points.validator');

const router = express.Router();

router.use(authenticate, authorize(...ADMIN_ROLES));

router.get('/dashboard', adminController.getDashboard);

router.get('/users', adminController.listUsers);
router.patch('/users/:id/status', validate(updateUserStatusSchema), adminController.updateUserStatus);

router.get('/listings', adminController.listAllListings);
router.get('/listings/pending', adminController.listPendingListings);
router.patch('/listings/:id/status', validate(updateListingStatusSchema), adminController.updateListingStatus);
router.post('/listings/:id/approve', validate(listingIdParamSchema), adminController.approveListing);
router.post('/listings/:id/reject', validate(rejectListingSchema), adminController.rejectListing);

router.get('/kyc/pending', adminController.listPendingKyc);
router.post('/kyc/:id/approve', validate(listingIdParamSchema), adminController.approveKyc);
router.post('/kyc/:id/reject', validate(rejectKycSchema), adminController.rejectKyc);

router.get('/bookings', adminController.listBookings);

router.get('/payouts', adminController.listPayouts);
router.post('/payouts/:id/process', validate(processPayoutSchema), adminController.processPayout);

router.get('/disputes', adminController.listDisputes);
router.post('/disputes/:id/resolve', validate(resolveDisputeSchema), adminController.resolveDispute);

router.get('/config', adminController.getConfigs);
router.put('/config/:key', validate(updateConfigSchema), adminController.updateConfig);

router.post('/content/faq', validate(createFaqSchema), adminController.createFaq);
router.delete('/content/faq/:id', validate(listingIdParamSchema), adminController.deleteFaq);

router.get('/support/tickets', adminController.listSupportTickets);
router.patch('/support/tickets/:id', validate(updateTicketSchema), adminController.updateSupportTicket);

router.get('/reviews/flagged', adminController.listFlaggedReviews);
router.patch('/reviews/:id/moderate', validate(moderateReviewSchema), adminController.moderateReview);

router.get('/insurance-claims', adminController.listInsuranceClaims);
router.patch('/insurance-claims/:id', validate(updateClaimSchema), adminController.updateInsuranceClaim);

router.get('/coupons', couponController.adminList);
router.post('/coupons', validate(createCouponSchema), couponController.adminCreate);
router.patch('/coupons/:id', validate(updateCouponSchema), couponController.adminUpdate);
router.delete('/coupons/:id', validate(couponIdParamSchema), couponController.adminDelete);

router.post('/points/adjust', validate(adjustPointsSchema), pointsController.adminAdjust);

router.get('/referrals', adminController.listReferrals);

router.get('/audit-logs', adminController.listAuditLogs);

module.exports = router;
