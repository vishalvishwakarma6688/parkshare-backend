const morgan = require('morgan');
const { generateUuid } = require('../utils/crypto');
const { morganStream } = require('../utils/logger');
const { isProduction } = require('../config/env');

const attachRequestId = (req, res, next) => {
  const incomingId = req.headers['x-request-id'];
  req.requestId = typeof incomingId === 'string' && incomingId.trim() ? incomingId.trim() : generateUuid();
  res.setHeader('X-Request-Id', req.requestId);
  next();
};

morgan.token('req-id', (req) => req.requestId || '-');

const format = isProduction
  ? ':req-id :remote-addr ":method :url HTTP/:http-version" :status :res[content-length] - :response-time ms'
  : ':req-id :method :url :status :res[content-length] - :response-time ms';

const httpLogger = morgan(format, {
  stream: morganStream,
  skip: (req) => req.path === '/api/v1/health' && isProduction,
});

module.exports = {
  attachRequestId,
  httpLogger,
};
