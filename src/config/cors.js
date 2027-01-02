const { env } = require('./env');
const { forbidden } = require('../utils/apiError');

const normalizeOrigin = (origin) => origin.trim().replace(/\/+$/, '');

const buildCorsOptions = () => {
  const raw = env.CORS_ORIGINS.trim();
  const allowedOrigins =
    raw === '*'
      ? '*'
      : raw
          .split(',')
          .map(normalizeOrigin)
          .filter(Boolean);

  return {
    origin: (origin, callback) => {
      if (!origin || allowedOrigins === '*') {
        return callback(null, true);
      }
      const normalized = normalizeOrigin(origin);
      if (allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }
      return callback(forbidden(`Origin ${origin} is not allowed by CORS`, 'CORS_ORIGIN_DENIED'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Device-Id', 'X-Request-Id'],
  };
};

module.exports = { buildCorsOptions };
