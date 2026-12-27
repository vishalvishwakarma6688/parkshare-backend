const { z } = require('zod');

const listMessagesSchema = {
  params: z.object({ id: z.string().uuid() }),
};

const sendMessageSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    body: z.string().trim().min(1).max(1000),
  }),
};

module.exports = { listMessagesSchema, sendMessageSchema };
