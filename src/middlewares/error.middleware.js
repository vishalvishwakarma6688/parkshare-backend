const { isProduction } = require('../config/env');
const { HTTP_STATUS } = require('../constants/httpStatus');
const { logger } = require('../utils/logger');
const { createApiError } = require('../utils/apiError');

const notFoundHandler = (req, _res, next) => {
  next(createApiError(HTTP_STATUS.NOT_FOUND, `Route not found: ${req.method} ${req.originalUrl}`, { code: 'ROUTE_NOT_FOUND' }));
};

const normalizeKnownError = (err) => {
  // Already an operational ApiError
  if (err.isOperational && err.statusCode) {
    return err;
  }

  // Prisma known request errors
  if (err.code === 'P2002') {
    const target = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : err.meta?.target || 'field';
    return createApiError(HTTP_STATUS.CONFLICT, `Duplicate value for unique field: ${target}`, {
      code: 'DUPLICATE_ENTRY',
    });
  }
  if (err.code === 'P2025') {
    return createApiError(HTTP_STATUS.NOT_FOUND, 'Requested record was not found', {
      code: 'RECORD_NOT_FOUND',
    });
  }
  if (err.code === 'P2003') {
    return createApiError(HTTP_STATUS.BAD_REQUEST, 'Invalid reference to a related record', {
      code: 'FOREIGN_KEY_VIOLATION',
    });
  }

  // Multer file upload errors
  if (err.name === 'MulterError') {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'Uploaded file exceeds maximum allowed size' : err.message;
    return createApiError(HTTP_STATUS.BAD_REQUEST, message, { code: err.code });
  }

  // Invalid JSON body
  if (err.type === 'entity.parse.failed') {
    return createApiError(HTTP_STATUS.BAD_REQUEST, 'Malformed JSON payload', { code: 'INVALID_JSON' });
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    return createApiError(HTTP_STATUS.UNAUTHORIZED, 'Invalid or expired authentication token', {
      code: 'TOKEN_INVALID',
    });
  }

  return err;
};

// eslint-disable-next-line no-unused-vars
const globalErrorHandler = (err, req, res, _next) => {
  const normalized = normalizeKnownError(err);
  const statusCode = normalized.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR;
  const isServerError = statusCode >= 500;

  const logMeta = {
    requestId: req.requestId,
    method: req.method,
    url: req.originalUrl,
    statusCode,
    userId: req.user?.id || null,
    ip: req.ip,
    code: normalized.code || null,
  };

  if (isServerError) {
    logger.error(normalized.message || 'Unhandled server error', { ...logMeta, stack: normalized.stack });
  } else {
    logger.warn(normalized.message || 'Request error', logMeta);
  }

  const responsePayload = {
    success: false,
    message: isServerError && isProduction ? 'Internal server error' : normalized.message || 'Something went wrong',
    ...(normalized.code && { code: normalized.code }),
    ...(normalized.errors && { errors: normalized.errors }),
    ...(req.requestId && { requestId: req.requestId }),
    ...(!isProduction && isServerError && { stack: normalized.stack }),
  };

  return res.status(statusCode).json(responsePayload);
};

module.exports = {
  notFoundHandler,
  globalErrorHandler,
};
