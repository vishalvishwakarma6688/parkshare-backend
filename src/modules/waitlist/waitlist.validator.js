const { z } = require('zod');
const { VEHICLE_TYPE } = require('../../constants');

const createWaitlistSchema = {
  body: z.object({
    label: z.string().trim().max(120).optional(),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    radiusKm: z.number().positive().max(25).default(3),
    vehicleSize: z
      .enum([VEHICLE_TYPE.TWO_WHEELER, VEHICLE_TYPE.HATCHBACK, VEHICLE_TYPE.SEDAN, VEHICLE_TYPE.SUV])
      .optional(),
    hasEv: z.boolean().optional(),
    maxHourlyPrice: z.number().positive().optional(),
  }),
};

const waitlistIdParamSchema = {
  params: z.object({ id: z.string().uuid() }),
};

module.exports = { createWaitlistSchema, waitlistIdParamSchema };
