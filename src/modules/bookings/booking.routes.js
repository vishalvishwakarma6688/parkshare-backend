const express = require('express');
const { authenticate, validate } = require('../../middlewares');
const {
  bookingIdParamSchema,
  createBookingSchema,
  quoteBookingSchema,
  cancelBookingSchema,
  checkInSchema,
  checkOutSchema,
  extendBookingSchema,
  sosSchema,
  verifyQrSchema,
  evSessionSchema,
  insuranceClaimSchema,
} = require('./booking.validator');
const bookingController = require('./booking.controller');
const { createReviewSchema } = require('../reviews/review.validator');
const reviewController = require('../reviews/review.controller');
const { listMessagesSchema, sendMessageSchema } = require('../messages/message.validator');
const messageController = require('../messages/message.controller');
const { createDisputeSchema } = require('../disputes/dispute.validator');
const disputeController = require('../disputes/dispute.controller');

const router = express.Router();

router.use(authenticate);

router.post('/quote', validate(quoteBookingSchema), bookingController.quoteBooking);
router.post('/verify-qr', validate(verifyQrSchema), bookingController.verifyQr);
router.post('/', validate(createBookingSchema), bookingController.createBooking);
router.get('/', bookingController.listBookings);
router.get('/:id', validate(bookingIdParamSchema), bookingController.getBookingById);
router.post('/:id/accept', validate(bookingIdParamSchema), bookingController.acceptBooking);
router.post('/:id/decline', validate(bookingIdParamSchema), bookingController.declineBooking);
router.post('/:id/cancel', validate(cancelBookingSchema), bookingController.cancelBooking);
router.get('/:id/check-in-pass', validate(bookingIdParamSchema), bookingController.getCheckInPass);
router.post('/:id/check-in', validate(checkInSchema), bookingController.checkIn);
router.post('/:id/check-out', validate(checkOutSchema), bookingController.checkOut);
router.post('/:id/confirm-checkout', validate(bookingIdParamSchema), bookingController.confirmCheckOut);
router.post('/:id/extend', validate(extendBookingSchema), bookingController.extendBooking);
router.post('/:id/sos', validate(sosSchema), bookingController.triggerSos);
router.get('/:id/invoice', validate(bookingIdParamSchema), bookingController.getInvoice);
router.post('/:id/ev-session', validate(evSessionSchema), bookingController.logEvSession);
router.post('/:id/insurance-claim', validate(insuranceClaimSchema), bookingController.submitInsuranceClaim);

// Booking-scoped sub-resources (matches PRD Section 10)
router.post('/:id/review', validate(createReviewSchema), reviewController.createReview);
router.get('/:id/messages', validate(listMessagesSchema), messageController.listMessages);
router.get('/:id/messages/unread', validate(listMessagesSchema), messageController.getUnread);
router.patch('/:id/messages/read', validate(listMessagesSchema), messageController.markRead);
router.post('/:id/messages', validate(sendMessageSchema), messageController.sendMessage);
router.post('/:id/dispute', validate(createDisputeSchema), disputeController.createDispute);

module.exports = router;
