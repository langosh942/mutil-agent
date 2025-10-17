const { ZodError } = require('zod');

function notFoundHandler(req, res, next) {
  res.status(404).json({ error: 'Not Found', message: `Route ${req.originalUrl} does not exist.` });
}

function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'ValidationError',
      message: 'Request validation failed',
      details: err.errors,
    });
  }

  if (err && typeof err.status === 'number') {
    return res.status(err.status).json({
      error: err.name || 'Error',
      message: err.message,
      details: err.details,
    });
  }

  // eslint-disable-next-line no-console
  console.error(err);
  return res.status(500).json({ error: 'InternalServerError', message: 'An unexpected error occurred.' });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
