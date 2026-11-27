'use strict';

const ApiError = require('../utils/ApiError');

/**
 * Validates req.body, req.query, and req.params against a Zod schema.
 * @param {import('zod').ZodTypeAny} schema
 */
function validate(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse({
      body: req.body,
      query: req.query,
      params: req.params,
    });

    if (!parsed.success) {
      const issues = parsed.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      return next(new ApiError(400, 'Validation failed', 'VALIDATION_ERROR', issues));
    }

    if (parsed.data.body !== undefined) {
      req.body = parsed.data.body;
    }
    if (parsed.data.query !== undefined) {
      req.query = parsed.data.query;
    }
    if (parsed.data.params !== undefined) {
      req.params = parsed.data.params;
    }

    return next();
  };
}

module.exports = {
  validate,
};
