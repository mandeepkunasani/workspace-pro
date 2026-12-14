const AppError = require('../utils/AppError');

// validate({ body, params, query }) with zod schemas; replaces values with parsed output
const validate = (schemas) => (req, _res, next) => {
  for (const key of ['params', 'query', 'body']) {
    if (!schemas[key]) continue;
    const result = schemas[key].safeParse(req[key] ?? {});
    if (!result.success) {
      const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
      throw AppError.badRequest(details[0] ? `${details[0].field ? `${details[0].field}: ` : ''}${details[0].message}` : 'Invalid input', 'VALIDATION_ERROR', details);
    }
    if (key === 'query') req.validatedQuery = result.data; // req.query is read-only in Express 5
    else req[key] = result.data;
  }
  next();
};

module.exports = validate;
