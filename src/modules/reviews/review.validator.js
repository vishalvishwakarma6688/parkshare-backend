const { z } = require('zod');

const createReviewSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(500).optional(),
  }),
};

module.exports = { createReviewSchema };
