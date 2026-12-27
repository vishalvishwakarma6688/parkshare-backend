const auth = require('./auth.middleware');
const { validate } = require('./validate.middleware');
const error = require('./error.middleware');
const rateLimiter = require('./rateLimiter.middleware');
const requestLogger = require('./requestLogger.middleware');
const { upload, uploadDirectory } = require('./upload.middleware');

module.exports = {
  ...auth,
  validate,
  ...error,
  ...rateLimiter,
  ...requestLogger,
  upload,
  uploadDirectory,
};
