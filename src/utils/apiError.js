const { HTTP_STATUS } = require('../constants/httpStatus');

/**
 * Factory function creating operational API errors (function-based, no classes).
 */
const createApiError = (statusCode, message, options = {}) => {
  const error = new Error(message);
  error.name = 'ApiError';
  error.statusCode = statusCode;
  error.code = options.code || null;
  error.errors = options.errors || null;
  error.isOperational = options.isOperational !== undefined ? options.isOperational : true;
  if (Error.captureStackTrace) {
    Error.captureStackTrace(error, createApiError);
  }
  return error;
};

const badRequest = (message = 'Bad request', errors = null, code = 'BAD_REQUEST') =>
  createApiError(HTTP_STATUS.BAD_REQUEST, message, { errors, code });

const unauthorized = (message = 'Authentication required', code = 'UNAUTHORIZED') =>
  createApiError(HTTP_STATUS.UNAUTHORIZED, message, { code });

const forbidden = (message = 'Access forbidden', code = 'FORBIDDEN') =>
  createApiError(HTTP_STATUS.FORBIDDEN, message, { code });

const notFound = (message = 'Resource not found', code = 'NOT_FOUND') =>
  createApiError(HTTP_STATUS.NOT_FOUND, message, { code });

const conflict = (message = 'Resource conflict', code = 'CONFLICT') =>
  createApiError(HTTP_STATUS.CONFLICT, message, { code });

const tooManyRequests = (message = 'Too many requests, please try again later', code = 'RATE_LIMITED') =>
  createApiError(HTTP_STATUS.TOO_MANY_REQUESTS, message, { code });

const internalError = (message = 'Internal server error', code = 'INTERNAL_ERROR') =>
  createApiError(HTTP_STATUS.INTERNAL_SERVER_ERROR, message, { code, isOperational: false });

module.exports = {
  createApiError,
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  conflict,
  tooManyRequests,
  internalError,
};
