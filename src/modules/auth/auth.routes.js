const express = require('express');
const { validate, otpRateLimiter, authenticate, optionalAuthenticate } = require('../../middlewares');
const { sendOtpSchema, verifyOtpSchema, refreshTokenSchema, logoutSchema, changePhoneSchema } = require('./auth.validator');
const authController = require('./auth.controller');

const router = express.Router();

router.post('/send-otp', otpRateLimiter, validate(sendOtpSchema), authController.sendOtp);
router.post('/verify-otp', validate(verifyOtpSchema), authController.verifyOtp);
router.post('/refresh', validate(refreshTokenSchema), authController.refresh);
router.post('/logout', optionalAuthenticate, validate(logoutSchema), authController.logout);
router.post('/change-phone', authenticate, validate(changePhoneSchema), authController.changePhone);

module.exports = router;
