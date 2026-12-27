const http = require('http');
const { createApp } = require('./app');
const { env, connectDatabase, disconnectDatabase } = require('./config');
const { initSocketServer } = require('./config/socket');
const { startBookingJobs, stopBookingJobs } = require('./jobs/bookingJobs');
const { logger, logDirectory } = require('./utils');

let server = null;
let io = null;

const startServer = async () => {
  try {
    await connectDatabase();

    const app = createApp();
    server = http.createServer(app);
    io = initSocketServer(server);

    server.listen(env.PORT, () => {
      logger.info(`${env.APP_NAME} running in ${env.NODE_ENV} mode on http://localhost:${env.PORT}${env.API_PREFIX}`);
      logger.info(`Swagger API docs available at http://localhost:${env.PORT}${env.API_PREFIX}/docs`);
      logger.info(`Logging initialized -> directory: ${logDirectory} (all.log, error.log)`);
      startBookingJobs();
    });
  } catch (err) {
    logger.error('Failed to start server', { error: err.message, stack: err.stack });
    process.exit(1);
  }
};

const shutdown = (signal) => {
  logger.warn(`${signal} received. Starting graceful shutdown...`);
  stopBookingJobs();

  const forceExitTimer = setTimeout(() => {
    logger.error('Graceful shutdown timed out. Forcing exit.');
    process.exit(1);
  }, 10000);

  if (io) {
    io.close();
  }

  if (server) {
    server.close(async () => {
      clearTimeout(forceExitTimer);
      await disconnectDatabase();
      logger.info('HTTP server closed cleanly');
      process.exit(0);
    });
  } else {
    clearTimeout(forceExitTimer);
    disconnectDatabase().finally(() => process.exit(0));
  }
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('uncaughtException', (err) => {
  logger.error('Uncaught Exception', { error: err.message, stack: err.stack });
  shutdown('uncaughtException');
});

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Promise Rejection', {
    error: reason instanceof Error ? reason.message : String(reason),
    stack: reason instanceof Error ? reason.stack : undefined,
  });
});

startServer();
