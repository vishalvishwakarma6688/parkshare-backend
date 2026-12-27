const { z } = require('zod');

const applyReferralSchema = {
  body: z.object({
    referralCode: z.string().trim().min(4).max(20),
  }),
};

const hostIdParamSchema = {
  params: z.object({ hostId: z.string().uuid() }),
};

module.exports = { applyReferralSchema, hostIdParamSchema };
