const paymentService = require('./payment.service');
const { asyncHandler, sendSuccess, sendCreated } = require('../../utils');

const createOrder = asyncHandler(async (req, res) => {
  const payment = await paymentService.createOrder(req.user.id, req.body);
  return sendCreated(res, payment, 'Payment order created');
});

const webhook = asyncHandler(async (req, res) => {
  const signature = req.headers['x-webhook-signature'] || null;
  const payment = await paymentService.handleWebhook(req.body, signature, req.body);
  return sendSuccess(res, payment, 'Webhook processed');
});

const getWallet = asyncHandler(async (req, res) => {
  const data = await paymentService.getWallet(req.user.id);
  return sendSuccess(res, data, 'Wallet fetched successfully');
});

const requestPayout = asyncHandler(async (req, res) => {
  const payout = await paymentService.requestPayout(req.user.id, req.body, req.ip);
  return sendCreated(res, payout, 'Payout requested successfully');
});

module.exports = {
  createOrder,
  webhook,
  getWallet,
  requestPayout,
};
