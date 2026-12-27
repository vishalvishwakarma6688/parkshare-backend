const { badRequest } = require('../utils/apiError');

/**
 * Validates req.body, req.query, and/or req.params against Zod schemas.
 * Replaces validated fields with parsed/coerced values.
 */
const validate = (schemas = {}) => (req, _res, next) => {
  const details = [];

  ['params', 'query', 'body'].forEach((target) => {
    const schema = schemas[target];
    if (!schema) return;

    const result = schema.safeParse(req[target]);
    if (!result.success) {
      result.error.issues.forEach((issue) => {
        details.push({
          location: target,
          field: issue.path.join('.'),
          message: issue.message,
        });
      });
    } else {
      req[target] = result.data;
    }
  });

  if (details.length > 0) {
    return next(badRequest('Validation failed', details, 'VALIDATION_ERROR'));
  }

  return next();
};

module.exports = { validate };
