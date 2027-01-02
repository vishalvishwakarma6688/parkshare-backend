const express = require('express');
const { authenticate, validate } = require('../../middlewares');
const { validateCouponSchema } = require('./coupon.validator');
const couponController = require('./coupon.controller');

const router = express.Router();

router.get('/active', couponController.listActive);
router.post('/validate', authenticate, validate(validateCouponSchema), couponController.validateCode);

module.exports = router;
