const { env } = require('./env');

const buildCorsOptions = () => {
  const raw = env.CORS_ORIGINS.trim();
  const allowedOrigins =
    raw === '*'
      ? '*'
      : raw
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean);

  return {
    origin: (origin, callback) => {
      if (!origin || allowedOrigins === '*' || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Device-Id', 'X-Request-Id'],
  };
};

module.exports = { buildCorsOptions };
