const { z } = require('zod');
const { TICKET_CATEGORY } = require('../../constants');

const createTicketSchema = {
  body: z.object({
    category: z
      .enum([
        TICKET_CATEGORY.ACCOUNT,
        TICKET_CATEGORY.PAYMENT,
        TICKET_CATEGORY.BOOKING,
        TICKET_CATEGORY.LISTING,
        TICKET_CATEGORY.SAFETY,
        TICKET_CATEGORY.OTHER,
      ])
      .default(TICKET_CATEGORY.OTHER),
    subject: z.string().trim().min(5).max(160),
    message: z.string().trim().min(10).max(2000),
    priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).default('NORMAL'),
  }),
};

const ticketIdParamSchema = {
  params: z.object({ id: z.string().uuid() }),
};

module.exports = { createTicketSchema, ticketIdParamSchema };
