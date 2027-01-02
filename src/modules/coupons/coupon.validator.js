const { z } = require('zod');
const { BOOKING_TYPE } = require('../../constants');

const couponIdParamSchema = {
  params: z.object({ id: z.string().uuid() }),
};

const validateCouponSchema = {
  body: z.object({
    code: z.string().trim().min(2).max(40),
    baseAmount: z.number().positive(),
    bookingType: z
      .enum([BOOKING_TYPE.HOURLY, BOOKING_TYPE.DAILY, BOOKING_TYPE.MONTHLY])
      .default(BOOKING_TYPE.HOURLY),
  }),
};

const createCouponSchema = {
  body: z.object({
    code: z
      .string()
      .trim()
      .min(3)
      .max(30)
      .transform((v) => v.toUpperCase()),
    title: z.string().trim().min(3).max(100),
    description: z.string().trim().max(300).optional().nullable(),
    discountType: z.enum(['FLAT', 'PERCENT']).default('FLAT'),
    discountValue: z.number().positive(),
    maxDiscount: z.number().positive().optional().nullable(),
    minOrderAmount: z.number().min(0).default(0),
    applicableTo: z.enum(['ALL', 'HOURLY', 'DAILY', 'MONTHLY']).default('ALL'),
    firstBookingOnly: z.boolean().default(false),
    usageLimit: z.number().int().positive().optional().nullable(),
    perUserLimit: z.number().int().positive().default(1),
    validFrom: z.string().datetime().optional(),
    validTo: z.string().datetime().optional().nullable(),
    isActive: z.boolean().default(true),
  }),
};

const updateCouponSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    title: z.string().trim().min(3).max(100).optional(),
    description: z.string().trim().max(300).optional().nullable(),
    discountType: z.enum(['FLAT', 'PERCENT']).optional(),
    discountValue: z.number().positive().optional(),
    maxDiscount: z.number().positive().optional().nullable(),
    minOrderAmount: z.number().min(0).optional(),
    applicableTo: z.enum(['ALL', 'HOURLY', 'DAILY', 'MONTHLY']).optional(),
    firstBookingOnly: z.boolean().optional(),
    usageLimit: z.number().int().positive().optional().nullable(),
    perUserLimit: z.number().int().positive().optional(),
    validTo: z.string().datetime().optional().nullable(),
    isActive: z.boolean().optional(),
  }),
};

module.exports = {
  couponIdParamSchema,
  validateCouponSchema,
  createCouponSchema,
  updateCouponSchema,
};
