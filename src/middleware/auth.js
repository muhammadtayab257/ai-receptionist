const jwt = require('jsonwebtoken');
const config = require('../config/config');
const { Business } = require('../models');
const { fail } = require('../utils/helpers');

/**
 * Protect routes with a Bearer JWT. On success attaches the authenticated
 * Business (password excluded by default scope) to req.business.
 */
async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return fail(res, 'Authentication required', 401);

    const payload = jwt.verify(token, config.jwt.secret);
    const business = await Business.findByPk(payload.id);
    if (!business || !business.is_active) {
      return fail(res, 'Account not found or inactive', 401);
    }

    req.business = business;
    req.businessId = business.id;
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') return fail(res, 'Session expired, please log in again', 401);
    return fail(res, 'Invalid authentication token', 401);
  }
}

module.exports = { authenticate };
