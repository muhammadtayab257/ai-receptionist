const jwt = require('jsonwebtoken');
const config = require('../config/config');
const { Business, BusinessProfile, sequelize } = require('../models');
const { success, fail, asyncHandler } = require('../utils/helpers');
const twilioService = require('../services/twilioService');

/**
 * Best-effort: buy a Twilio number and wire its webhooks for a new business.
 * Never throws — if it fails (trial 1-number limit, no credit, Twilio down),
 * the account is still created and a number can be assigned later.
 */
async function autoProvisionNumber(business) {
  if (!config.twilio.autoProvision) return;
  try {
    const { phoneNumber } = await twilioService.provisionNumber({
      areaCode: config.twilio.provisionAreaCode,
    });
    business.twilio_number = phoneNumber;
    await business.save();
    console.log(`[provision] ${business.business_name} -> ${phoneNumber}`);
  } catch (err) {
    console.warn(`[provision] skipped for ${business.business_name}: ${err.message}`);
  }
}

/**
 * Build a signed JWT for a business.
 */
function signToken(business) {
  return jwt.sign({ id: business.id, email: business.email }, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
  });
}

/**
 * Strip the password before returning a business object to the client.
 */
function publicBusiness(business) {
  const json = business.toJSON();
  delete json.password;
  return json;
}

/**
 * POST /api/auth/register
 * Creates a business plus an empty profile in one transaction.
 */
const register = asyncHandler(async (req, res) => {
  const { owner_name, business_name, email, password, phone_number } = req.body;

  if (!owner_name || !business_name || !email || !password) {
    return fail(res, 'owner_name, business_name, email and password are required', 422);
  }
  if (password.length < 6) {
    return fail(res, 'Password must be at least 6 characters', 422);
  }

  const existing = await Business.findOne({ where: { email: email.toLowerCase() } });
  if (existing) return fail(res, 'An account with that email already exists', 409);

  const result = await sequelize.transaction(async (t) => {
    const business = await Business.create(
      {
        owner_name,
        business_name,
        email: email.toLowerCase(),
        password,
        phone_number: phone_number || null,
      },
      { transaction: t }
    );

    // Seed an empty profile so the dashboard always has something to load.
    await BusinessProfile.create(
      {
        business_id: business.id,
        working_hours: {},
        services: [],
        faqs: [],
        welcome_message: `Thank you for calling ${business_name}. How can I help you today?`,
        owner_notification_phone: phone_number || null,
      },
      { transaction: t }
    );

    return business;
  });

  // Auto-assign a phone number (best-effort, never blocks signup).
  await autoProvisionNumber(result);

  const token = signToken(result);
  return success(res, { token, business: publicBusiness(result) }, 'Account created', 201);
});

/**
 * POST /api/auth/login
 */
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return fail(res, 'Email and password are required', 422);

  // Need the password hash for this query, so use the withPassword scope.
  const business = await Business.scope('withPassword').findOne({
    where: { email: email.toLowerCase() },
  });
  if (!business) return fail(res, 'Invalid email or password', 401);

  const ok = await business.validatePassword(password);
  if (!ok) return fail(res, 'Invalid email or password', 401);

  if (!business.is_active) return fail(res, 'This account is inactive', 403);

  const token = signToken(business);
  return success(res, { token, business: publicBusiness(business) }, 'Logged in');
});

/**
 * POST /api/auth/logout
 * JWT is stateless, so logout is handled client-side by dropping the token.
 * Endpoint exists for symmetry / future token-blacklist support.
 */
const logout = asyncHandler(async (req, res) => {
  return success(res, null, 'Logged out');
});

/**
 * GET /api/auth/me
 */
const me = asyncHandler(async (req, res) => {
  const business = await Business.findByPk(req.businessId, {
    include: [{ model: BusinessProfile, as: 'profile' }],
  });
  if (!business) return fail(res, 'Account not found', 404);
  return success(res, { business }, 'OK');
});

/**
 * POST /api/auth/change-password  (authenticated)
 */
const changePassword = asyncHandler(async (req, res) => {
  const { current_password, new_password } = req.body;
  if (!current_password || !new_password) {
    return fail(res, 'Current and new passwords are required', 422);
  }
  if (new_password.length < 6) {
    return fail(res, 'New password must be at least 6 characters', 422);
  }

  const business = await Business.scope('withPassword').findByPk(req.businessId);
  if (!business) return fail(res, 'Account not found', 404);

  const ok = await business.validatePassword(current_password);
  if (!ok) return fail(res, 'Current password is incorrect', 401);

  business.password = new_password; // hashed by the beforeSave hook
  await business.save();
  return success(res, null, 'Password updated');
});

module.exports = { register, login, logout, me, changePassword };
