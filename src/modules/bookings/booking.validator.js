const { z } = require('zod');
const { BOOKING_TYPE } = require('../../constants');

const bookingIdParamSchema = {
  params: z.object({ id: z.string().uuid() }),
};

const createBookingSchema = {
  body: z.object({
    spotId: z.string().uuid(),
    vehicleId: z.string().uuid(),
    bookingType: z.enum([BOOKING_TYPE.HOURLY, BOOKING_TYPE.DAILY, BOOKING_TYPE.MONTHLY]).default(BOOKING_TYPE.HOURLY),
    startTime: z.string().datetime(),
    endTime: z.string().datetime(),
    couponCode: z.string().trim().min(2).max(40).optional(),
    usePoints: z.boolean().optional().default(false),
  }),
};

const cancelBookingSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    reason: z.string().trim().max(300).optional(),
  }),
};

const checkInSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    otp: z.string().trim().regex(/^\d{4,6}$/).optional(),
    photoUrl: z.string().trim().url().optional(),
  }),
};

const checkOutSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    photoUrl: z.string().trim().url().optional(),
  }),
};

const extendBookingSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    newEndTime: z.string().datetime(),
  }),
};

const quoteBookingSchema = {
  body: z.object({
    spotId: z.string().uuid(),
    bookingType: z.enum([BOOKING_TYPE.HOURLY, BOOKING_TYPE.DAILY, BOOKING_TYPE.MONTHLY]).default(BOOKING_TYPE.HOURLY),
    startTime: z.string().datetime(),
    endTime: z.string().datetime(),
    couponCode: z.string().trim().min(2).max(40).optional(),
    usePoints: z.boolean().optional().default(false),
  }),
};

const sosSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    note: z.string().trim().max(500).optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
  }),
};

const verifyQrSchema = {
  body: z.object({
    qrPayload: z.string().trim().min(5),
  }),
};

const evSessionSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    kwhConsumed: z.number().positive().max(200),
    meterRef: z.string().trim().max(100).optional(),
    endedAt: z.string().datetime().optional(),
  }),
};

const insuranceClaimSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    incidentType: z.enum(['SCRATCH', 'DENT', 'THEFT', 'THIRD_PARTY_DAMAGE']),
    description: z.string().trim().min(10).max(1500),
    evidence: z.array(z.string().trim().url()).max(10).default([]),
    claimAmount: z.number().min(0).default(0),
  }),
};

module.exports = {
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
};
