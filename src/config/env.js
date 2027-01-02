const dotenv = require('dotenv');
const { z } = require('zod');

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  API_PREFIX: z.string().default('/api/v1'),
  APP_NAME: z.string().default('ParkShare API'),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  CORS_ORIGINS: z.string().default('*'),

  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 chars'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('30d'),

  DATA_ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'DATA_ENCRYPTION_KEY must be a 64-character hex string (32 bytes)'),

  OTP_LENGTH: z.coerce.number().int().min(4).max(8).default(6),
  OTP_EXPIRY_MINUTES: z.coerce.number().int().positive().default(5),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(3),
  OTP_LOCK_MINUTES: z.coerce.number().int().positive().default(15),
  OTP_MAX_REQUESTS_PER_HOUR: z.coerce.number().int().positive().default(5),
  OTP_DEV_FIXED_CODE: z.string().optional(),
  ADMIN_PHONES: z.string().optional(),
  ADMIN_OTP_CODE: z.string().optional(),

  RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().positive().default(15),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(200),

  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'http', 'verbose', 'debug', 'silly']).default('info'),
  LOG_DIR: z.string().default('logs'),
  LOG_MAX_SIZE: z.string().default('10m'),
  LOG_MAX_FILES: z.string().default('14d'),

  UPLOAD_DIR: z.string().default('uploads'),
  UPLOAD_MAX_SIZE_MB: z.coerce.number().positive().default(5),

  PLATFORM_COMMISSION_PERCENT: z.coerce.number().min(0).max(50).default(12),
  SEEKER_SERVICE_FEE_INR: z.coerce.number().min(0).default(10),
  OVERSTAY_MULTIPLIER: z.coerce.number().min(1).default(1.5),
  HOST_REQUEST_TIMEOUT_MINUTES: z.coerce.number().int().positive().default(30),
  CHECKOUT_AUTO_CONFIRM_MINUTES: z.coerce.number().int().positive().default(30),
  GST_PERCENT: z.coerce.number().min(0).max(28).default(18),
  LATE_CANCEL_HOST_SHARE_PERCENT: z.coerce.number().min(0).max(100).default(50),
  MIN_SPOT_PHOTOS: z.coerce.number().int().min(1).default(3),
  HOST_GEO_CHECK_MAX_KM: z.coerce.number().positive().default(1),
  PAYMENT_WEBHOOK_SECRET: z.string().optional(),
  BOOKING_JOB_INTERVAL_SECONDS: z.coerce.number().int().min(10).default(60),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
  // eslint-disable-next-line no-console
  console.error(`Invalid environment configuration:\n${details}`);
  process.exit(1);
}

const env = parsed.data;

const isProduction = env.NODE_ENV === 'production';
const isDevelopment = env.NODE_ENV === 'development';
const isTest = env.NODE_ENV === 'test';

module.exports = {
  env,
  isProduction,
  isDevelopment,
  isTest,
};
