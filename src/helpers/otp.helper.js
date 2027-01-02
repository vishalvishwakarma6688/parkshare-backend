const { env, isProduction } = require('../config/env');
const { generateNumericOtp, sha256, safeCompare } = require('../utils/crypto');
const { addMinutes, addHours } = require('../utils/date');

const ADMIN_FIXED_OTP = env.ADMIN_OTP_CODE || '114970';

const normalizePhone = (rawPhone) => {
  const digits = String(rawPhone).replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits;
  if (digits.length === 10) return `+91${digits}`;
  return `+${digits}`;
};

const getConfiguredAdminPhones = () =>
  (env.ADMIN_PHONES || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .map(normalizePhone);

const isConfiguredAdminPhone = (phone) => getConfiguredAdminPhones().includes(normalizePhone(phone));

const createOtpValue = ({ isAdmin = false } = {}) => {
  if (isAdmin) {
    return ADMIN_FIXED_OTP;
  }
  if (!isProduction && env.OTP_DEV_FIXED_CODE) {
    return env.OTP_DEV_FIXED_CODE;
  }
  return generateNumericOtp(env.OTP_LENGTH);
};

const hashOtp = (phone, code) => sha256(`${phone}:${code}`);

const verifyOtpHash = (phone, inputCode, storedHash) => safeCompare(hashOtp(phone, inputCode), storedHash);

const getOtpExpiry = () => addMinutes(new Date(), env.OTP_EXPIRY_MINUTES);

const getOtpLockUntil = () => addMinutes(new Date(), env.OTP_LOCK_MINUTES);

const getOtpRateLimitWindowStart = () => addHours(new Date(), -1);

module.exports = {
  createOtpValue,
  isConfiguredAdminPhone,
  hashOtp,
  verifyOtpHash,
  getOtpExpiry,
  getOtpLockUntil,
  getOtpRateLimitWindowStart,
  normalizePhone,
};
