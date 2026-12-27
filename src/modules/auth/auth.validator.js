const { z } = require('zod');
const { ROLES } = require('../../constants');

const phoneSchema = z
  .string()
  .trim()
  .min(10, 'Phone number must be at least 10 digits')
  .max(15, 'Phone number is too long')
  .regex(/^\+?[0-9\s-]+$/, 'Invalid phone number format');

const sendOtpSchema = {
  body: z.object({
    phone: phoneSchema,
    purpose: z.enum(['LOGIN', 'RECOVERY', 'PHONE_CHANGE']).default('LOGIN'),
  }),
};

const verifyOtpSchema = {
  body: z.object({
    phone: phoneSchema,
    otp: z.string().trim().regex(/^\d{4,8}$/, 'OTP must be 4 to 8 digits'),
    role: z.enum([ROLES.SEEKER, ROLES.HOST, ROLES.BOTH]).optional(),
    name: z.string().trim().min(2).max(100).optional(),
    deviceId: z.string().trim().max(120).optional(),
    platform: z.enum(['android', 'ios', 'web']).optional(),
    fcmToken: z.string().trim().max(500).optional(),
  }),
};

const refreshTokenSchema = {
  body: z.object({
    refreshToken: z.string().trim().min(10, 'Refresh token is required'),
    deviceId: z.string().trim().max(120).optional(),
  }),
};

const logoutSchema = {
  body: z.object({
    refreshToken: z.string().trim().optional(),
    allDevices: z.boolean().optional().default(false),
  }),
};

const changePhoneSchema = {
  body: z.object({
    newPhone: phoneSchema,
    otp: z.string().trim().regex(/^\d{4,8}$/, 'OTP must be 4 to 8 digits'),
  }),
};

module.exports = {
  sendOtpSchema,
  verifyOtpSchema,
  refreshTokenSchema,
  logoutSchema,
  changePhoneSchema,
};
