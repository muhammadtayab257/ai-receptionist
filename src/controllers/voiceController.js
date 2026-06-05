const twilio = require('twilio');
const config = require('../config/config');
const { success, fail, asyncHandler } = require('../utils/helpers');

const { AccessToken } = twilio.jwt;
const { VoiceGrant } = AccessToken;

/**
 * GET /api/voice/token
 * Mints a short-lived Twilio access token so the browser softphone can place
 * an outbound call through our TwiML App (which routes into the AI flow).
 *
 * NOTE: this endpoint is intentionally open so the standalone /softphone page
 * can fetch a token without logging in. It's a dev/demo tool — for production
 * you'd put it behind auth.
 */
const getToken = asyncHandler(async (req, res) => {
  const { accountSid, apiKeySid, apiKeySecret, twimlAppSid } = config.twilio;
  if (!apiKeySid || !apiKeySecret || !twimlAppSid) {
    return fail(
      res,
      'Softphone is not configured. Set TWILIO_API_KEY_SID, TWILIO_API_KEY_SECRET and TWILIO_TWIML_APP_SID, then run scripts/setup-twiml-app.js.',
      503
    );
  }

  const identity = 'web-caller';
  const token = new AccessToken(accountSid, apiKeySid, apiKeySecret, { identity });
  token.addGrant(
    new VoiceGrant({ outgoingApplicationSid: twimlAppSid, incomingAllow: false })
  );

  return success(res, { token: token.toJwt(), identity }, 'OK');
});

module.exports = { getToken };
