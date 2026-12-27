const { z } = require('zod');

const createSocietySchema = {
  body: z.object({
    name: z.string().trim().min(3).max(120),
    city: z.string().trim().min(2).max(60).default('Noida'),
    address: z.string().trim().min(5).max(300),
    rwaContactName: z.string().trim().max(100).optional(),
    rwaContactPhone: z.string().trim().max(20).optional(),
    maxOutsideVehicles: z.number().int().min(1).max(1000).default(50),
  }),
};

const updateQuotaSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    maxOutsideVehicles: z.number().int().min(0).max(1000).optional(),
    isPartnerApproved: z.boolean().optional(),
  }),
};

const idParamSchema = {
  params: z.object({ id: z.string().uuid() }),
};

module.exports = { createSocietySchema, updateQuotaSchema, idParamSchema };
