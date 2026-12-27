const express = require('express');
const { authenticate, validate } = require('../../middlewares');
const { createOrderSchema, webhookSchema, createPayoutSchema } = require('./payment.validator');
const paymentController = require('./payment.controller');

const router = express.Router();

router.post('/payments/create-order', authenticate, validate(createOrderSchema), paymentController.createOrder);
router.post('/payments/webhook', validate(webhookSchema), paymentController.webhook);
router.get('/wallet', authenticate, paymentController.getWallet);
router.post('/payouts', authenticate, validate(createPayoutSchema), paymentController.requestPayout);

module.exports = router;
