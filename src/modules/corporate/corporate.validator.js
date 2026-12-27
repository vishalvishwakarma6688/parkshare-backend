const { z } = require('zod');

const createCorporateSchema = {
  body: z.object({
    companyName: z.string().trim().min(2).max(120),
    gstNumber: z.string().trim().max(20).optional(),
    billingEmail: z.string().trim().email(),
    monthlySeats: z.number().int().min(1).max(1000).default(10),
    monthlyRate: z.number().min(0).default(0),
  }),
};

const addMemberSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    userId: z.string().uuid(),
    employeeCode: z.string().trim().max(40).optional(),
    role: z.enum(['MANAGER', 'EMPLOYEE']).default('EMPLOYEE'),
  }),
};

const idParamSchema = {
  params: z.object({ id: z.string().uuid() }),
};

module.exports = { createCorporateSchema, addMemberSchema, idParamSchema };
