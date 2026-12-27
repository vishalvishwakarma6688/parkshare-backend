const fs = require('fs');
const path = require('path');
const winston = require('winston');
const { env, isProduction } = require('../config/env');

const logDirectory = path.resolve(process.cwd(), env.LOG_DIR);

if (!fs.existsSync(logDirectory)) {
  fs.mkdirSync(logDirectory, { recursive: true });
}

const LOG_LEVELS = {
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  verbose: 4,
  debug: 5,
  silly: 6,
};

const LOG_COLORS = {
  error: 'red',
  warn: 'yellow',
  info: 'green',
  http: 'magenta',
  verbose: 'cyan',
  debug: 'blue',
  silly: 'gray',
};

winston.addColors(LOG_COLORS);

const parseMaxSizeBytes = (sizeStr) => {
  const match = /^(\d+)(k|m|g)?$/i.exec(String(sizeStr).trim());
  if (!match) return 10 * 1024 * 1024;
  const value = Number(match[1]);
  const unit = (match[2] || '').toLowerCase();
  if (unit === 'k') return value * 1024;
  if (unit === 'm') return value * 1024 * 1024;
  if (unit === 'g') return value * 1024 * 1024 * 1024;
  return value;
};

const maxsize = parseMaxSizeBytes(env.LOG_MAX_SIZE);
const maxFiles = 14;

const fileFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
  winston.format.errors({ stack: true }),
  winston.format.splat(),
  winston.format.printf(({ timestamp, level, message, stack, ...meta }) => {
    const metaKeys = Object.keys(meta).filter((key) => key !== 'service');
    const metaString = metaKeys.length > 0 ? ` | ${JSON.stringify(meta)}` : '';
    const stackString = stack ? `\n${stack}` : '';
    return `[${timestamp}] [${level.toUpperCase()}] ${message}${metaString}${stackString}`;
  })
);

const consoleFormat = winston.format.combine(
  winston.format.colorize({ all: true }),
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.printf(({ timestamp, level, message, stack, ...meta }) => {
    const metaKeys = Object.keys(meta).filter((key) => key !== 'service');
    const metaString = metaKeys.length > 0 ? ` ${JSON.stringify(meta)}` : '';
    const stackString = stack ? `\n${stack}` : '';
    return `[${timestamp}] ${level}: ${message}${metaString}${stackString}`;
  })
);

const transports = [
  // Single master log file containing ALL log levels (error, warn, info, http, verbose, debug)
  new winston.transports.File({
    filename: path.join(logDirectory, 'all.log'),
    level: 'silly',
    maxsize,
    maxFiles,
    tailable: true,
    format: fileFormat,
  }),
  // Dedicated error log file for fast incident triage
  new winston.transports.File({
    filename: path.join(logDirectory, 'error.log'),
    level: 'error',
    maxsize,
    maxFiles,
    tailable: true,
    format: fileFormat,
  }),
  new winston.transports.Console({
    level: isProduction ? 'info' : env.LOG_LEVEL,
    format: consoleFormat,
  }),
];

const logger = winston.createLogger({
  levels: LOG_LEVELS,
  level: isProduction ? 'http' : env.LOG_LEVEL,
  defaultMeta: { service: 'parkshare-api' },
  transports,
  exceptionHandlers: [
    new winston.transports.File({
      filename: path.join(logDirectory, 'exceptions.log'),
      maxsize,
      maxFiles,
      format: fileFormat,
    }),
  ],
  rejectionHandlers: [
    new winston.transports.File({
      filename: path.join(logDirectory, 'rejections.log'),
      maxsize,
      maxFiles,
      format: fileFormat,
    }),
  ],
  exitOnError: false,
});

// Stream adapter for Morgan HTTP request logging -> Winston (logs into console + all.log)
const morganStream = {
  write: (message) => {
    logger.http(message.trim());
  },
};

module.exports = {
  logger,
  morganStream,
  logDirectory,
};
