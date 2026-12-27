const { env, isProduction, isDevelopment, isTest } = require('./env');
const { buildCorsOptions } = require('./cors');
const { prisma, connectDatabase, disconnectDatabase } = require('./database');

module.exports = {
  env,
  isProduction,
  isDevelopment,
  isTest,
  buildCorsOptions,
  prisma,
  connectDatabase,
  disconnectDatabase,
};
