class AppError extends Error {
  constructor(status, message, code, details) {
    super(message);
    this.status = status;
    this.code = code || undefined;
    this.details = details;
  }
  static badRequest(msg, code, details) { return new AppError(400, msg, code || 'BAD_REQUEST', details); }
  static unauthorized(msg = 'Authentication required', code = 'UNAUTHORIZED') { return new AppError(401, msg, code); }
  static forbidden(msg = 'You do not have permission to do that', code = 'FORBIDDEN') { return new AppError(403, msg, code); }
  static notFound(msg = 'Resource not found') { return new AppError(404, msg, 'NOT_FOUND'); }
  static conflict(msg, code = 'CONFLICT') { return new AppError(409, msg, code); }
  static paymentRequired(msg, code = 'PLAN_LIMIT') { return new AppError(402, msg, code); }
  static unavailable(msg, code = 'UNAVAILABLE') { return new AppError(503, msg, code); }
}
module.exports = AppError;
