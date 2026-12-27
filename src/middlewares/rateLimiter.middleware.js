const rateLimit = require('express-rate-limit');
const { env } = require('../config/env');
const { HTTP_STATUS } = require('../constants/httpStatus');

const createRateLimiter = ({ windowMs, max, message }) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(HTTP_STATUS.TOO_MANY_REQUESTS).json({
        success: false,
        code: 'RATE_LIMITED',
        message,
      });
    },
  });

const apiRateLimiter = createRateLimiter({
  windowMs: env.RATE_LIMIT_WINDOW_MINUTES * 60 * 1000,
  max: env.RATE_LIMIT_MAX_REQUESTS,
  message: 'Too many requests from this IP, please try again later',
});

const otpRateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: env.OTP_MAX_REQUESTS_PER_HOUR * 2, // IP-level guard; phone-level 5/hr enforced in DB
  message: 'Too many OTP requests, please try again after an hour',
});

module.exports = {
  createRateLimiter,
  apiRateLimiter,
  otpRateLimiter,
};
