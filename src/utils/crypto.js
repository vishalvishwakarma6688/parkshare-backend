const crypto = require('crypto');
const { env } = require('../config/env');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

const getKeyBuffer = () => Buffer.from(env.DATA_ENCRYPTION_KEY, 'hex');

const generateNumericOtp = (length = env.OTP_LENGTH) => {
  const max = 10 ** length;
  const num = crypto.randomInt(0, max);
  return String(num).padStart(length, '0');
};

const generateRandomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('hex');

const generateShortCode = (prefix = 'PS', length = 8) => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < length; i += 1) {
    result += chars[crypto.randomInt(0, chars.length)];
  }
  return `${prefix}-${result}`;
};

const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

const safeCompare = (a, b) => {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

const encryptField = (plainText) => {
  if (plainText === null || plainText === undefined || plainText === '') return null;
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, getKeyBuffer(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plainText), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
};

const decryptField = (cipherText) => {
  if (!cipherText) return null;
  const parts = String(cipherText).split(':');
  if (parts.length !== 3) return null;
  const [ivHex, authTagHex, encryptedHex] = parts;
  const decipher = crypto.createDecipheriv(ALGORITHM, getKeyBuffer(), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
};

const generateUuid = () => crypto.randomUUID();

module.exports = {
  generateNumericOtp,
  generateRandomToken,
  generateShortCode,
  sha256,
  safeCompare,
  encryptField,
  decryptField,
  generateUuid,
};
