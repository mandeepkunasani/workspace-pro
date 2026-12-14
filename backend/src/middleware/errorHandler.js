const env = require('../config/env');
const AppError = require('../utils/AppError');

const notFound = (req, _res, next) => next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found`));

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, _next) => {
  let error = err;
  if (err?.code === 'P2002') error = AppError.conflict('A record with these details already exists');
  else if (err?.code === 'P2025') error = AppError.notFound();
  else if (err?.name === 'MulterError') {
    error = AppError.badRequest(err.code === 'LIMIT_FILE_SIZE' ? `File exceeds the ${env.MAX_UPLOAD_MB} MB limit` : err.message, 'UPLOAD_ERROR');
  } else if (err?.type === 'entity.parse.failed') error = AppError.badRequest('Malformed JSON body');
  else if (err?.type === 'entity.too.large') error = new AppError(413, 'Request body too large', 'PAYLOAD_TOO_LARGE');

  if (!(error instanceof AppError)) {
    if (!env.isTest) console.error('[error]', req.method, req.originalUrl, err);
    error = new AppError(500, env.isProd ? 'Something went wrong. Please try again.' : err.message || 'Internal error', 'INTERNAL_ERROR');
  }
  res.status(error.status).json({ error: { message: error.message, code: error.code, details: error.details } });
};

module.exports = { notFound, errorHandler };
