const express = require('express');
const { authenticate, validate } = require('../../middlewares');
const { createTicketSchema, ticketIdParamSchema } = require('./support.validator');
const supportController = require('./support.controller');

const router = express.Router();

router.use(authenticate);

router.post('/tickets', validate(createTicketSchema), supportController.createTicket);
router.get('/tickets/mine', supportController.listMine);
router.get('/tickets/:id', validate(ticketIdParamSchema), supportController.getOne);

module.exports = router;
