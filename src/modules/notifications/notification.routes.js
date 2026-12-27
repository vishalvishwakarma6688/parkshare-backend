const express = require('express');
const { z } = require('zod');
const { authenticate, validate } = require('../../middlewares');
const notificationController = require('./notification.controller');

const router = express.Router();

const idParamSchema = { params: z.object({ id: z.string().uuid() }) };

router.use(authenticate);

router.get('/', notificationController.listNotifications);
router.patch('/read-all', notificationController.markAllAsRead);
router.patch('/:id/read', validate(idParamSchema), notificationController.markAsRead);

module.exports = router;
