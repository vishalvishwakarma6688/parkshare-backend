const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const { parseDurationToMs } = require('../utils/date');
const { generateUuid } = require('../utils/crypto');

const signAccessToken = (user) => {
  const payload = {
    sub: user.id,
    role: user.role,
    trustLevel: user.trustLevel,
    type: 'access',
    jti: generateUuid(),
  };

  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN,
  });
};

const signRefreshToken = (user) => {
  const payload = {
    sub: user.id,
    type: 'refresh',
    jti: generateUuid(),
  };

  const token = jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN,
  });

  const expiresAt = new Date(Date.now() + parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN));
  return { token, expiresAt };
};

const verifyAccessToken = (token) => jwt.verify(token, env.JWT_ACCESS_SECRET);

const verifyRefreshToken = (token) => jwt.verify(token, env.JWT_REFRESH_SECRET);

module.exports = {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
};
