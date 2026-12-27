const { prisma } = require('../../config/database');
const { env } = require('../../config/env');
const { asyncHandler, sendSuccess } = require('../../utils');
const { HTTP_STATUS } = require('../../constants');

const getHealth = asyncHandler(async (_req, res) => {
  let database = 'up';
  let statusCode = HTTP_STATUS.OK;

  try {
    await prisma.$queryRawUnsafe('SELECT 1');
  } catch {
    database = 'down';
    statusCode = HTTP_STATUS.SERVICE_UNAVAILABLE;
  }

  return res.status(statusCode).json({
    success: database === 'up',
    message: database === 'up' ? 'Service is healthy' : 'Database connectivity issue',
    data: {
      service: env.APP_NAME,
      environment: env.NODE_ENV,
      status: database === 'up' ? 'ok' : 'degraded',
      database,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
});

module.exports = { getHealth };
