const twilio = require('twilio');
const config = require('../config/config');

// Lazily create the client so the app can still boot (e.g. for auth-only
// testing) before real Twilio credentials are filled in.
let client = null;
function getClient() {
  if (!client) {
    if (!config.twilio.accountSid || !config.twilio.authToken) {
      throw new Error('Twilio credentials are not configured');
    }
    client = twilio(config.twilio.accountSid, config.twilio.authToken);
  }
  return client;
}

const { VoiceResponse } = twilio.twiml;

// Amazon Polly *Generative* voice via Twilio — the most human-sounding option
// (natural intonation + pauses). Swap the name to try others, e.g.
// Polly.Matthew-Generative (male), Polly.Ruth-Generative, Polly.Stephen-Generative.
const VOICE = { voice: 'Polly.Matthew-Neural', language: 'en-US' };

/**
 * Absolute callback URL for a given Twilio webhook path. Twilio needs a public
 * URL it can reach (ngrok during local dev), so we resolve against PUBLIC_BASE_URL.
 */
function callbackUrl(path) {
  return `${config.publicBaseUrl.replace(/\/$/, '')}${path}`;
}

// Words the recognizer is most likely to hear — biasing toward these noticeably
// improves accuracy in noisy conditions. Pass extra (e.g. service names) via opts.
const BASE_HINTS = [
  'yes', 'no', 'appointment', 'booking', 'book', 'cancel', 'reschedule', 'message',
  'today', 'tomorrow', 'morning', 'afternoon', 'evening',
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
  'AM', 'PM', "o'clock",
];

/**
 * Build TwiML that speaks `text` and then listens for the caller's speech,
 * posting the transcription to /api/calls/gather.
 *
 * @param {string} text
 * @param {object} [opts]
 * @param {string[]} [opts.hints] Extra likely words (e.g. the business's services).
 */
function gatherSpeech(text, opts = {}) {
  const hints = [...BASE_HINTS, ...(opts.hints || [])].join(', ');
  const twiml = new VoiceResponse();
  const gather = twiml.gather({
    input: 'speech',
    action: callbackUrl('/api/calls/gather'),
    method: 'POST',
    speechTimeout: 'auto',
    language: 'en-US',
    actionOnEmptyResult: true,
    // Telephony-tuned recognition — much better with background noise / phone audio.
    speechModel: 'phone_call',
    enhanced: true,
    hints,
  });
  gather.say(VOICE, text);
  // If the gather collected nothing, loop back so we re-prompt instead of hanging up.
  twiml.redirect(callbackUrl('/api/calls/gather'));
  return twiml.toString();
}

/**
 * Build TwiML that speaks `text` and then hangs up.
 */
function sayAndHangup(text) {
  const twiml = new VoiceResponse();
  twiml.say(VOICE, text);
  twiml.hangup();
  return twiml.toString();
}

/**
 * Build TwiML that speaks `text` then forwards the call to `forwardTo`.
 */
function sayAndDial(text, forwardTo) {
  const twiml = new VoiceResponse();
  twiml.say(VOICE, text);
  if (forwardTo) {
    twiml.dial(forwardTo);
  } else {
    twiml.hangup();
  }
  return twiml.toString();
}

/**
 * Point an existing Twilio number at our call webhooks. Use this when a number
 * is assigned/forwarded to a business, or to re-point numbers after the public
 * URL (ngrok) changes.
 *
 * @param {string} sid  The IncomingPhoneNumber SID (starts with "PN").
 */
async function configureNumberWebhooks(sid) {
  return getClient().incomingPhoneNumbers(sid).update({
    voiceUrl: callbackUrl('/api/calls/incoming'),
    voiceMethod: 'POST',
    statusCallback: callbackUrl('/api/calls/status'),
    statusCallbackMethod: 'POST',
  });
}

/**
 * Buy an available US number and wire its voice webhook to this backend in one
 * step. Returns { phoneNumber, sid }. Throws if none are available or the
 * purchase fails (caller decides whether that's fatal).
 *
 * @param {object} [opts]
 * @param {string} [opts.areaCode] Preferred area code (e.g. "313").
 */
async function provisionNumber({ areaCode } = {}) {
  const client = getClient();

  // Try the preferred area code first, then fall back to any US local number.
  const searches = [];
  if (areaCode) searches.push({ areaCode, voiceEnabled: true });
  searches.push({ voiceEnabled: true });

  let candidate = null;
  for (const params of searches) {
    const list = await client.availablePhoneNumbers('US').local.list({ ...params, limit: 1 });
    if (list.length) {
      candidate = list[0];
      break;
    }
  }
  if (!candidate) throw new Error('No US numbers available to provision');

  const bought = await client.incomingPhoneNumbers.create({
    phoneNumber: candidate.phoneNumber,
    voiceUrl: callbackUrl('/api/calls/incoming'),
    voiceMethod: 'POST',
    statusCallback: callbackUrl('/api/calls/status'),
    statusCallbackMethod: 'POST',
  });

  return { phoneNumber: bought.phoneNumber, sid: bought.sid };
}

/**
 * Send an SMS. Returns the message SID. (Used heavily on Day 2 for
 * notifications; included here so the service surface is complete.)
 */
async function sendSms(to, body) {
  if (!to) return null;
  const message = await getClient().messages.create({
    to,
    from: config.twilio.phoneNumber,
    body,
  });
  return message.sid;
}

module.exports = {
  getClient,
  gatherSpeech,
  sayAndHangup,
  sayAndDial,
  sendSms,
  callbackUrl,
  configureNumberWebhooks,
  provisionNumber,
};
