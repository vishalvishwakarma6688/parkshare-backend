const express = require('express');
const { authenticate } = require('../../middlewares');
const pointsController = require('./points.controller');

const router = express.Router();

router.use(authenticate);
router.get('/me', pointsController.getMe);

module.exports = router;
