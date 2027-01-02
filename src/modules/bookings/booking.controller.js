const bookingService = require('./booking.service');
const { asyncHandler, sendSuccess, sendCreated, sendPaginated } = require('../../utils');

const createBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.createBooking(req.user.id, req.body, req.ip);
  return sendCreated(res, booking, 'Booking created successfully');
});

const listBookings = asyncHandler(async (req, res) => {
  const { items, pagination } = await bookingService.listBookings(req.user.id, req.query);
  return sendPaginated(res, items, pagination, 'Bookings fetched');
});

const getBookingById = asyncHandler(async (req, res) => {
  const booking = await bookingService.getBookingById(req.params.id, req.user.id);
  return sendSuccess(res, booking, 'Booking details fetched');
});

const acceptBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.respondToBookingRequest(req.params.id, req.user.id, true);
  return sendSuccess(res, booking, 'Booking request accepted');
});

const declineBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.respondToBookingRequest(req.params.id, req.user.id, false);
  return sendSuccess(res, booking, 'Booking request declined');
});

const cancelBooking = asyncHandler(async (req, res) => {
  const result = await bookingService.cancelBooking(req.params.id, req.user.id, req.body.reason);
  return sendSuccess(res, result, 'Booking cancelled');
});

const checkIn = asyncHandler(async (req, res) => {
  const booking = await bookingService.checkIn(req.params.id, req.user.id, req.body);
  return sendSuccess(res, booking, 'Checked in successfully');
});

const checkOut = asyncHandler(async (req, res) => {
  const result = await bookingService.checkOut(req.params.id, req.user.id, req.body);
  return sendSuccess(res, result, 'Checked out successfully');
});

const extendBooking = asyncHandler(async (req, res) => {
  const result = await bookingService.extendBooking(req.params.id, req.user.id, req.body.newEndTime);
  return sendSuccess(res, result, 'Booking extended successfully');
});

const quoteBooking = asyncHandler(async (req, res) => {
  const quote = await bookingService.quoteBooking(req.body, req.user?.id ?? null);
  return sendSuccess(res, quote, 'Booking price breakup calculated');
});

const getCheckInPass = asyncHandler(async (req, res) => {
  const pass = await bookingService.getCheckInPass(req.params.id, req.user.id);
  return sendSuccess(res, pass, 'Check-in pass fetched');
});

const confirmCheckOut = asyncHandler(async (req, res) => {
  const booking = await bookingService.confirmCheckOut(req.params.id, req.user.id);
  return sendSuccess(res, booking, 'Check-out confirmed and earnings released to wallet');
});

const triggerSos = asyncHandler(async (req, res) => {
  const result = await bookingService.triggerSos(req.params.id, req.user.id, req.body, req.ip);
  return sendSuccess(res, result, 'SOS alert dispatched to support team');
});

const getInvoice = asyncHandler(async (req, res) => {
  const invoice = await bookingService.getBookingInvoice(req.params.id, req.user.id);
  return sendSuccess(res, invoice, 'GST invoice generated');
});

const verifyQr = asyncHandler(async (req, res) => {
  const result = await bookingService.verifyQrCheckIn(req.body.qrPayload);
  return sendSuccess(res, result, 'Check-in QR verified successfully');
});

const logEvSession = asyncHandler(async (req, res) => {
  const result = await bookingService.logEvSession(req.params.id, req.user.id, req.body);
  return sendCreated(res, result, 'EV charging session recorded');
});

const submitInsuranceClaim = asyncHandler(async (req, res) => {
  const claim = await bookingService.submitInsuranceClaim(req.params.id, req.user.id, req.body);
  return sendCreated(res, claim, 'Insurance claim submitted');
});

module.exports = {
  quoteBooking,
  createBooking,
  listBookings,
  getBookingById,
  acceptBooking,
  declineBooking,
  cancelBooking,
  getCheckInPass,
  verifyQr,
  checkIn,
  checkOut,
  confirmCheckOut,
  extendBooking,
  triggerSos,
  getInvoice,
  logEvSession,
  submitInsuranceClaim,
};
