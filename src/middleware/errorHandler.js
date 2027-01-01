import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';

export function notFoundHandler(_req, _res, next) {
  next(new AppError(404, 'API endpoint not found.'));
}

export function errorHandler(err, req, res, _next) {
  let statusCode = 500;
  let message = 'Internal server error.';
  let errors = undefined;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
    errors = err.errors;
  } else if (err?.code === 11000) {
    statusCode = 409;
    const duplicateFields = Object.keys(err.keyPattern || {});
    if (duplicateFields.includes('email')) {
      message = 'An account with this email already exists.';
    } else if (duplicateFields.includes('employee')) {
      message = 'You already have an open check-in session.';
    } else {
      message = 'A record with this value already exists.';
    }
  } else if (err?.name === 'CastError') {
    statusCode = 400;
    message = 'Invalid identifier format.';
  } else if (err?.name === 'ValidationError') {
    statusCode = 400;
    message = 'Validation failed.';
    errors = Object.values(err.errors || {}).map((item) => ({
      field: item.path,
      message: item.message,
    }));
  } else if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    message = 'Invalid JSON request body.';
  } else if (err?.name === 'JsonWebTokenError' || err?.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Session expired or invalid. Please log in again.';
  } else if (err?.status === 413) {
    statusCode = 413;
    message = 'Request body is too large.';
  }

  if (statusCode >= 500) {
    logger.error('ERROR', 'API request failed', { requestId: res.get('X-Request-Id'), type: err?.name, method: req.method });
  }

  const payload = {
    success: false,
    message,
  };
  if (errors && errors.length > 0) {
    payload.errors = errors;
  }

  res.status(statusCode).json(payload);
}
