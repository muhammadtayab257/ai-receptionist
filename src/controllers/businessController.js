const { Business, BusinessProfile } = require('../models');
const { success, fail, asyncHandler } = require('../utils/helpers');
const twilioService = require('../services/twilioService');

/**
 * Ensure a profile row exists for the business and return it.
 */
async function getOrCreateProfile(businessId) {
  let profile = await BusinessProfile.findOne({ where: { business_id: businessId } });
  if (!profile) {
    profile = await BusinessProfile.create({ business_id: businessId });
  }
  return profile;
}

/**
 * GET /api/business/profile
 * Returns the business core info plus its profile (hours/services/faqs).
 */
const getProfile = asyncHandler(async (req, res) => {
  const business = await Business.findByPk(req.businessId, {
    include: [{ model: BusinessProfile, as: 'profile' }],
  });
  if (!business) return fail(res, 'Business not found', 404);
  return success(res, { business }, 'OK');
});

/**
 * PUT /api/business/profile
 * Updates core business fields and a few profile fields in one call.
 */
const updateProfile = asyncHandler(async (req, res) => {
  const business = await Business.findByPk(req.businessId);
  if (!business) return fail(res, 'Business not found', 404);

  const editable = ['owner_name', 'business_name', 'address', 'phone_number', 'timezone', 'twilio_number'];
  editable.forEach((field) => {
    if (req.body[field] !== undefined) business[field] = req.body[field];
  });
  await business.save();

  const profile = await getOrCreateProfile(req.businessId);
  if (req.body.welcome_message !== undefined) profile.welcome_message = req.body.welcome_message;
  if (req.body.owner_notification_phone !== undefined) {
    profile.owner_notification_phone = req.body.owner_notification_phone;
  }
  await profile.save();

  const fresh = await Business.findByPk(req.businessId, {
    include: [{ model: BusinessProfile, as: 'profile' }],
  });
  return success(res, { business: fresh }, 'Profile updated');
});

/**
 * PUT /api/business/hours
 * Body: { working_hours: { monday: { open, start, end }, ... } }
 */
const updateHours = asyncHandler(async (req, res) => {
  const { working_hours } = req.body;
  if (!working_hours || typeof working_hours !== 'object') {
    return fail(res, 'working_hours object is required', 422);
  }
  const profile = await getOrCreateProfile(req.businessId);
  profile.working_hours = working_hours;
  await profile.save();
  return success(res, { working_hours: profile.working_hours }, 'Working hours updated');
});

/**
 * PUT /api/business/services
 * Body: { services: [{ name, price, duration_mins, description }] }
 */
const updateServices = asyncHandler(async (req, res) => {
  const { services } = req.body;
  if (!Array.isArray(services)) return fail(res, 'services must be an array', 422);
  const profile = await getOrCreateProfile(req.businessId);
  profile.services = services;
  await profile.save();
  return success(res, { services: profile.services }, 'Services updated');
});

/**
 * PUT /api/business/faqs
 * Body: { faqs: [{ question, answer }] }
 */
const updateFaqs = asyncHandler(async (req, res) => {
  const { faqs } = req.body;
  if (!Array.isArray(faqs)) return fail(res, 'faqs must be an array', 422);
  const profile = await getOrCreateProfile(req.businessId);
  profile.faqs = faqs;
  await profile.save();
  return success(res, { faqs: profile.faqs }, 'FAQs updated');
});

/**
 * POST /api/business/provision-number
 * Buys a Twilio number, wires its webhooks, and assigns it to this business.
 * Body (optional): { area_code: "313" }
 */
const provisionNumber = asyncHandler(async (req, res) => {
  const business = await Business.findByPk(req.businessId);
  if (!business) return fail(res, 'Business not found', 404);

  try {
    const { phoneNumber } = await twilioService.provisionNumber({
      areaCode: req.body.area_code,
    });
    business.twilio_number = phoneNumber;
    await business.save();
    return success(res, { twilio_number: phoneNumber }, 'Phone number assigned');
  } catch (err) {
    return fail(res, `Could not provision a number: ${err.message}`, 502);
  }
});

module.exports = {
  getProfile,
  updateProfile,
  updateHours,
  updateServices,
  updateFaqs,
  provisionNumber,
};
