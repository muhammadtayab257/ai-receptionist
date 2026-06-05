const config = require('../config/config');
const { fail } = require('../utils/helpers');

/**
 * 404 handler for unmatched routes.
 */
function notFound(req, res) {
  return fail(res, `Route not found: ${req.method} ${req.originalUrl}`, 404);
}

/**
 * Central error handler. Translates common Sequelize errors into clean
 * client-facing messages and hides stack traces outside development.
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  console.error('[error]', err);

  if (err.name === 'SequelizeUniqueConstraintError') {
    const field = err.errors && err.errors[0] ? err.errors[0].path : 'field';
    return fail(res, `That ${field} is already in use`, 409);
  }

  if (err.name === 'SequelizeValidationError') {
    const details = err.errors.map((e) => ({ field: e.path, message: e.message }));
    return fail(res, 'Validation failed', 422, details);
  }

  const status = err.status || 500;
  const message = status === 500 ? 'Internal server error' : err.message;
  const details = config.env === 'development' ? err.stack : undefined;
  return fail(res, message, status, details);
}

module.exports = { notFound, errorHandler };
