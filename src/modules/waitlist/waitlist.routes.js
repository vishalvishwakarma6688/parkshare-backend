const express = require('express');
const { authenticate, validate } = require('../../middlewares');
const { createWaitlistSchema, waitlistIdParamSchema } = require('./waitlist.validator');
const waitlistController = require('./waitlist.controller');

const router = express.Router();

router.use(authenticate);

router.post('/', validate(createWaitlistSchema), waitlistController.createAlert);
router.get('/mine', waitlistController.listMine);
router.delete('/:id', validate(waitlistIdParamSchema), waitlistController.removeAlert);

module.exports = router;
