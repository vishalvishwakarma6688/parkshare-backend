const { z } = require('zod');
const { DISPUTE_REASON } = require('../../constants');

const createDisputeSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    reason: z.enum([
      DISPUTE_REASON.SPOT_OCCUPIED,
      DISPUTE_REASON.VEHICLE_BLOCKED,
      DISPUTE_REASON.DAMAGE,
      DISPUTE_REASON.OVERSTAY,
      DISPUTE_REASON.RUDE_BEHAVIOUR,
      DISPUTE_REASON.OTHER,
    ]),
    description: z.string().trim().min(5).max(1000),
    evidence: z.array(z.string().trim().url()).max(10).default([]),
  }),
};

module.exports = { createDisputeSchema };
