const { PrismaClient } = require('@prisma/client');
const { isDevelopment } = require('./env');
const { logger } = require('../utils/logger');

const prisma = new PrismaClient({
  log: isDevelopment
    ? [
        { emit: 'event', level: 'query' },
        { emit: 'event', level: 'warn' },
        { emit: 'event', level: 'error' },
      ]
    : [
        { emit: 'event', level: 'warn' },
        { emit: 'event', level: 'error' },
      ],
});

if (isDevelopment) {
  prisma.$on('query', (event) => {
    logger.debug(`Prisma Query: ${event.query} | params=${event.params} | ${event.duration}ms`);
  });
}

prisma.$on('warn', (event) => {
  logger.warn(`Prisma Warning: ${event.message}`);
});

prisma.$on('error', (event) => {
  logger.error(`Prisma Error: ${event.message}`);
});

const connectDatabase = async () => {
  await prisma.$connect();
  // Enable foreign key constraints and WAL mode for better SQLite concurrency
  await prisma.$executeRawUnsafe('PRAGMA foreign_keys = ON;');
  await prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
  logger.info('SQLite database connected via Prisma (WAL & foreign_keys enabled)');
};

const disconnectDatabase = async () => {
  await prisma.$disconnect();
  logger.info('Database connection closed');
};

module.exports = {
  prisma,
  connectDatabase,
  disconnectDatabase,
};
