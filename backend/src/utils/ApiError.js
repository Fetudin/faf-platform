class ApiError extends Error {
  constructor(status, message, code = 'ERROR', details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
  static badRequest(m, code = 'BAD_REQUEST', d) { return new ApiError(400, m, code, d); }
  static unauthorized(m = 'Authentication required', code = 'UNAUTHORIZED') { return new ApiError(401, m, code); }
  static forbidden(m = 'You do not have permission to do this', code = 'FORBIDDEN') { return new ApiError(403, m, code); }
  static notFound(m = 'Not found') { return new ApiError(404, m, 'NOT_FOUND'); }
  static conflict(m, code = 'CONFLICT') { return new ApiError(409, m, code); }
  static tooMany(m) { return new ApiError(429, m, 'RATE_LIMITED'); }
}
module.exports = ApiError;