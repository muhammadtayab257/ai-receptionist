/**
 * Simulate a phone call WITHOUT Twilio or a real phone.
 *
 * Twilio just POSTs form-encoded params to our webhooks, so this script does
 * the same thing a real call would: greet -> speak -> AI replies -> hang up.
 * It exercises the real Groq AI brain + booking/message/FAQ logic and writes a
 * real call log (and any appointment/message) you can see in the dashboard.
 *
 * Usage:
 *   node scripts/sim-call.js                 # runs the "booking" scenario
 *   node scripts/sim-call.js message         # a specific scenario
 *   node scripts/sim-call.js all             # run every scenario in sequence
 *   node scripts/sim-call.js booking "+13135550199"   # scenario + business number
 *
 * Scenarios: booking | message | faq | transfer | conflict | all
 */

const BASE = process.env.SIM_BASE || 'http://localhost:3000';
const TO_DEFAULT = '+13135550199'; // Michigan Demo Clinic's twilio_number

// Each scenario scripts what the "caller" says, turn by turn.
const SCENARIOS = {
  booking: {
    title: 'Book an appointment',
    from: '+13135551234',
    turns: [
      'Hi, I would like to book a follow up visit.',
      'My name is Alex Johnson.',
      'This Friday at 11 AM please.',
      "No that's all, thank you!",
    ],
  },
  message: {
    title: 'Leave a message for the owner',
    from: '+13135552222',
    turns: [
      'Hi, can you take a message for the doctor?',
      'This is Maria Lopez. Please ask Dr. Smith to call me back about my lab results.',
      'My number is 313-555-2222. Thank you!',
    ],
  },
  faq: {
    title: 'Ask FAQ questions (hours / insurance / parking)',
    from: '+13135553333',
    turns: [
      'Do you accept insurance?',
      'And is there parking available?',
      'Great, what are your hours on Saturday?',
      "Perfect, that's all I needed. Bye!",
    ],
  },
  transfer: {
    title: 'Ask to speak to a human',
    from: '+13135554444',
    turns: [
      'I have a complicated billing issue, can I speak to a real person please?',
      'Yes, please connect me to someone.',
    ],
  },
  conflict: {
    title: 'Double-booking — request a slot already taken',
    from: '+13135556666',
    turns: [
      'I want to book a general consultation tomorrow at 2 PM.',
      'My name is Dana Price and my number is 313-555-6666.',
      'Yes, tomorrow at 2 PM works.',
    ],
  },
  complex: {
    title: 'Complicated — browses, asks for a service we lack, picks a closed day, books + leaves a message',
    from: '+13135557777',
    turns: [
      'Hi there, what services do you offer and how much do they cost?',
      'Do you also do dental cleanings?',
      "Okay, then let's do a general consultation instead.",
      'Can I come in this Sunday?',
      'Alright, Monday at 10 AM works. My name is Diana Cole.',
      "Oh, and can you please tell the doctor I've been having frequent headaches?",
      "No, that's everything. Thank you so much!",
    ],
  },
};

// Pull the spoken text out of the TwiML <Say> tags so we can print it nicely.
function extractSay(xml) {
  const matches = [...xml.matchAll(/<Say[^>]*>([\s\S]*?)<\/Say>/g)];
  return matches.map((m) => m[1].trim()).join(' ');
}

async function post(path, params) {
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
  });
  return res.text();
}

async function runScenario(key, to) {
  const sc = SCENARIOS[key];
  const callSid = 'CA_sim_' + Math.floor(Math.random() * 1e9);

  console.log(`\n╔══════════════════════════════════════════════════════════`);
  console.log(`║  Scenario: ${sc.title}`);
  console.log(`║  Dialing ${to} from ${sc.from}`);
  console.log(`╚══════════════════════════════════════════════════════════`);

  const greet = await post('/api/calls/incoming', { CallSid: callSid, From: sc.from, To: to });
  console.log('🤖 Aria :', extractSay(greet));

  for (const speech of sc.turns) {
    console.log('\n📞 Caller:', speech);
    const reply = await post('/api/calls/gather', { CallSid: callSid, SpeechResult: speech });
    console.log('🤖 Aria :', extractSay(reply));
  }

  await post('/api/calls/status', { CallSid: callSid, CallStatus: 'completed', CallDuration: '68' });
  console.log('\n— call ended —');
}

(async () => {
  const arg = (process.argv[2] || 'booking').toLowerCase();
  const to = process.argv[3] || TO_DEFAULT;

  const keys = arg === 'all' ? Object.keys(SCENARIOS) : [arg];
  if (!keys.every((k) => SCENARIOS[k])) {
    console.error(`Unknown scenario "${arg}". Options: ${Object.keys(SCENARIOS).join(', ')}, all`);
    process.exit(1);
  }

  for (const key of keys) {
    await runScenario(key, to);
  }

  console.log('\n=== Done. Check the dashboard / call logs / appointments / messages. ===\n');
})().catch((e) => {
  console.error('Simulation failed:', e.message);
  process.exit(1);
});
