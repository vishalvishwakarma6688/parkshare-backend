const { z } = require('zod');

const createOrderSchema = {
  body: z.object({
    bookingId: z.string().uuid(),
    gateway: z.enum(['RAZORPAY', 'CASHFREE', 'MOCK']).default('MOCK'),
    method: z.enum(['UPI', 'CARD', 'NETBANKING', 'WALLET']).optional(),
  }),
};

const webhookSchema = {
  body: z.object({
    orderId: z.string().min(3),
    gatewayRef: z.string().min(3),
    status: z.enum(['CAPTURED', 'FAILED']),
    method: z.enum(['UPI', 'CARD', 'NETBANKING', 'WALLET']).optional(),
  }),
};

const createPayoutSchema = {
  body: z.object({
    amount: z.number().positive(),
    mode: z.enum(['STANDARD', 'INSTANT']).default('STANDARD'),
    destination: z.string().trim().min(4).max(120).optional(),
  }),
};

module.exports = {
  createOrderSchema,
  webhookSchema,
  createPayoutSchema,
};
