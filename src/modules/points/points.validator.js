const { z } = require('zod');

const adjustPointsSchema = {
  body: z.object({
    userId: z.string().uuid(),
    points: z.number().int().refine((v) => v !== 0, 'Points delta cannot be zero'),
    description: z.string().trim().min(3).max(200),
  }),
};

module.exports = { adjustPointsSchema };
