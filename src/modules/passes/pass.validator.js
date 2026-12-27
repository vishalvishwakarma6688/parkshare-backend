const { z } = require('zod');

const createPassSchema = {
  body: z.object({
    spotId: z.string().uuid(),
    vehicleId: z.string().uuid(),
    startDate: z.string().datetime().optional(),
    autoRenew: z.boolean().default(true),
  }),
};

const passIdParamSchema = {
  params: z.object({ id: z.string().uuid() }),
};

const updatePassSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    autoRenew: z.boolean().optional(),
    status: z.enum(['ACTIVE', 'PAUSED']).optional(),
  }),
};

module.exports = {
  createPassSchema,
  passIdParamSchema,
  updatePassSchema,
};
