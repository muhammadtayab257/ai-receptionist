/**
 * Create (or update) the Twilio TwiML App that the browser softphone uses.
 *
 * The app's Voice URL points at our /api/calls/incoming webhook, so a call
 * placed from the browser runs the exact same AI receptionist flow as a real
 * phone call. The resulting App SID is written into .env automatically.
 *
 * Prereqs: TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN + PUBLIC_BASE_URL set, and
 * ngrok running (so PUBLIC_BASE_URL is a public https URL).
 *
 * Run:  node scripts/setup-twiml-app.js
 */
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const twilio = require('twilio');

function writeEnv(key, value) {
  const envPath = path.join(__dirname, '..', '.env');
  let txt = fs.readFileSync(envPath, 'utf8');
  const line = `${key}=${value}`;
  txt = new RegExp(`^${key}=.*$`, 'm').test(txt)
    ? txt.replace(new RegExp(`^${key}=.*$`, 'm'), line)
    : txt.trimEnd() + '\n' + line + '\n';
  fs.writeFileSync(envPath, txt);
}

(async () => {
  const base = process.env.PUBLIC_BASE_URL;
  if (!base || !base.startsWith('https')) {
    throw new Error('PUBLIC_BASE_URL must be a public https URL (start ngrok + run sync-ngrok first).');
  }
  const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
  const voiceUrl = base + '/api/calls/incoming';

  let app;
  if (process.env.TWILIO_TWIML_APP_SID) {
    app = await client.applications(process.env.TWILIO_TWIML_APP_SID).update({ voiceUrl, voiceMethod: 'POST' });
    console.log('Updated existing TwiML App:', app.sid);
  } else {
    app = await client.applications.create({
      friendlyName: 'Aria Browser Softphone',
      voiceUrl,
      voiceMethod: 'POST',
    });
    console.log('Created TwiML App:', app.sid);
    writeEnv('TWILIO_TWIML_APP_SID', app.sid);
    console.log('✅ TWILIO_TWIML_APP_SID written to .env');
  }
  console.log('   Voice URL ->', voiceUrl);
  console.log('\nNow (re)start the backend:  npm start   then open  /softphone');
})().catch((e) => {
  console.error('setup failed:', e.message);
  process.exit(1);
});
