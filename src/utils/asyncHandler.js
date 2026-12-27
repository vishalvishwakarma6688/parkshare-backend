/**
 * Wraps an async Express route handler or middleware so rejected promises
 * are automatically forwarded to Express error handling middleware.
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = { asyncHandler };
