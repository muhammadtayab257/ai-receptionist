/**
 * Sync the live ngrok URL into the app + Twilio.
 *
 * ngrok's free URL changes every time you restart it, and that URL is used in
 * two places: PUBLIC_BASE_URL (.env) and the Twilio number's voice webhook.
 * This script reads the current ngrok URL and updates BOTH automatically.
 *
 * Run it AFTER starting ngrok, and BEFORE starting the backend:
 *   1) ngrok http 3000        (in its own terminal)
 *   2) node scripts/sync-ngrok.js
 *   3) npm start
 */
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const TWILIO_NUMBER = process.env.TWILIO_PHONE_NUMBER;

async function getNgrokUrl() {
  const res = await fetch('http://127.0.0.1:4040/api/tunnels');
  const json = await res.json();
  const url = (json.tunnels || []).map((t) => t.public_url).find((u) => u && u.startsWith('https'));
  if (!url) throw new Error('No https ngrok tunnel found — is ngrok running?');
  return url;
}

function updateEnv(url) {
  const envPath = path.join(__dirname, '..', '.env');
  let txt = fs.readFileSync(envPath, 'utf8');
  txt = txt.replace(/^PUBLIC_BASE_URL=.*$/m, `PUBLIC_BASE_URL=${url}`);
  fs.writeFileSync(envPath, txt);
}

async function updateTwilio(url) {
  if (!TWILIO_NUMBER) return console.warn('   (no TWILIO_PHONE_NUMBER set — skipping Twilio update)');
  const twilio = require('twilio');
  const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
  const nums = await client.incomingPhoneNumbers.list({ phoneNumber: TWILIO_NUMBER, limit: 1 });
  if (!nums.length) return console.warn(`   (number ${TWILIO_NUMBER} not found in Twilio — skipping)`);
  await client.incomingPhoneNumbers(nums[0].sid).update({
    voiceUrl: url + '/api/calls/incoming',
    voiceMethod: 'POST',
    statusCallback: url + '/api/calls/status',
    statusCallbackMethod: 'POST',
  });

  // Keep the browser-softphone TwiML App pointed at the new URL too.
  if (process.env.TWILIO_TWIML_APP_SID) {
    await client.applications(process.env.TWILIO_TWIML_APP_SID).update({
      voiceUrl: url + '/api/calls/incoming',
      voiceMethod: 'POST',
    });
    console.log('✅ TwiML App (softphone) webhook updated');
  }
}

(async () => {
  const url = await getNgrokUrl();
  console.log('ngrok URL:', url);
  updateEnv(url);
  console.log('✅ .env PUBLIC_BASE_URL updated');
  await updateTwilio(url);
  console.log('✅ Twilio webhook updated ->', url + '/api/calls/incoming');
  console.log('\nNow (re)start the backend:  npm start');
})().catch((e) => {
  console.error('sync failed:', e.message);
  process.exit(1);
});
