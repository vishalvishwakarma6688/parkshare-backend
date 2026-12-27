const { z } = require('zod');
const { SPOT_TYPE, VEHICLE_TYPE, SPOT_STATUS } = require('../../constants');

const pricingSchema = z.object({
  hourly: z.number().positive().optional().nullable(),
  daily: z.number().positive().optional().nullable(),
  monthly: z.number().positive().optional().nullable(),
  deposit: z.number().min(0).default(0),
});

const createSpotSchema = {
  body: z.object({
    title: z.string().trim().min(5).max(120),
    description: z.string().trim().max(1000).optional(),
    societyName: z.string().trim().max(120).optional(),
    tower: z.string().trim().max(40).optional(),
    spotNumber: z.string().trim().max(40).optional(),
    address: z.string().trim().min(5).max(300),
    city: z.string().trim().min(2).max(60).default('Noida'),
    pincode: z.string().trim().regex(/^\d{6}$/, 'Pincode must be 6 digits').optional(),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    type: z.enum([SPOT_TYPE.COVERED, SPOT_TYPE.OPEN, SPOT_TYPE.BASEMENT]),
    vehicleSize: z.enum([
      VEHICLE_TYPE.TWO_WHEELER,
      VEHICLE_TYPE.HATCHBACK,
      VEHICLE_TYPE.SEDAN,
      VEHICLE_TYPE.SUV,
    ]),
    hasEv: z.boolean().default(false),
    instantBook: z.boolean().default(false),
    photos: z.array(z.string().trim().url()).max(10).default([]),
    videoUrl: z.string().trim().url().optional(),
    rules: z.array(z.string().trim().max(120)).max(20).default([]),
    ownershipProofUrl: z.string().trim().url().optional(),
    societyDeclaration: z.boolean().default(false),
    hostLat: z.number().min(-90).max(90).optional(),
    hostLng: z.number().min(-180).max(180).optional(),
    submitAsDraft: z.boolean().optional().default(false),
    pricing: pricingSchema.optional(),
  }),
};

const updateSpotSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: createSpotSchema.body.partial().extend({
    status: z
      .enum([SPOT_STATUS.DRAFT, SPOT_STATUS.PAUSED, SPOT_STATUS.ACTIVE, SPOT_STATUS.PENDING_APPROVAL])
      .optional(),
  }),
};

const spotIdParamSchema = {
  params: z.object({ id: z.string().uuid() }),
};

const searchSpotsSchema = {
  query: z.object({
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
    radius: z.coerce.number().positive().max(50).default(5),
    q: z.string().trim().min(1).max(100).optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    type: z.enum([SPOT_TYPE.COVERED, SPOT_TYPE.OPEN, SPOT_TYPE.BASEMENT]).optional(),
    vehicleSize: z
      .enum([VEHICLE_TYPE.TWO_WHEELER, VEHICLE_TYPE.HATCHBACK, VEHICLE_TYPE.SEDAN, VEHICLE_TYPE.SUV])
      .optional(),
    hasEv: z.enum(['true', 'false']).optional(),
    maxHourlyPrice: z.coerce.number().positive().optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(50).default(20),
  }),
};

const availabilitySchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    slots: z
      .array(
        z.object({
          dayOfWeek: z.number().int().min(0).max(6),
          startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format'),
          endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format'),
          validFrom: z.string().datetime().optional(),
          validTo: z.string().datetime().optional(),
          isActive: z.boolean().default(true),
        })
      )
      .min(1),
  }),
};

const blackoutSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    startDatetime: z.string().datetime(),
    endDatetime: z.string().datetime(),
    reason: z.string().trim().max(200).optional(),
  }),
};

const suggestedPriceSchema = {
  query: z.object({
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
    radius: z.coerce.number().positive().max(20).default(5),
    type: z.enum([SPOT_TYPE.COVERED, SPOT_TYPE.OPEN, SPOT_TYPE.BASEMENT]).optional(),
    vehicleSize: z
      .enum([VEHICLE_TYPE.TWO_WHEELER, VEHICLE_TYPE.HATCHBACK, VEHICLE_TYPE.SEDAN, VEHICLE_TYPE.SUV])
      .optional(),
  }),
};

const calendarQuerySchema = {
  params: z.object({ id: z.string().uuid() }),
  query: z.object({
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
  }),
};

const heatmapQuerySchema = {
  query: z.object({
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
    radius: z.coerce.number().positive().max(50).default(10),
    gridSizeKm: z.coerce.number().positive().max(5).default(1),
  }),
};

module.exports = {
  createSpotSchema,
  updateSpotSchema,
  spotIdParamSchema,
  searchSpotsSchema,
  availabilitySchema,
  blackoutSchema,
  suggestedPriceSchema,
  calendarQuerySchema,
  heatmapQuerySchema,
};
