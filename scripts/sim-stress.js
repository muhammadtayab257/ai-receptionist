/**
 * Stress test: 10 COMPLICATED calls run CONCURRENTLY against the live backend.
 *
 * Each scenario is a tricky multi-intent conversation designed to break the AI
 * or the guardrails: mid-call changes of mind, services we don't offer, closed
 * days / out-of-hours requests, self-corrections, combined booking+message,
 * fake emergencies, vague ramblers, etc.
 *
 * Usage:
 *   node scripts/sim-stress.js                # run all 10 at once
 *   node scripts/sim-stress.js "+13135550199" # target a specific business number
 *
 * Because calls run in parallel, each conversation buffers its own lines and
 * prints as one block when it finishes (so the output isn't interleaved).
 */

const BASE = process.env.SIM_BASE || 'http://localhost:3000';
const TO = process.argv[2] || '+13135550199'; // Michigan Demo Clinic

// Michigan Demo Clinic offers: General Consultation, Follow Up Visit, Blood Test.
// Hours: Mon-Fri 9-5, Sat 10-2, Sun closed.  (Today is Friday.)
const SCENARIOS = [
  {
    title: '1. Indecisive — browses services, switches, asks for a closed day',
    from: '+13135550001',
    turns: [
      'Hi, what services do you offer?',
      'How much is the blood test?',
      "Hmm, actually I'd rather do a general consultation instead.",
      'Can I come in on Sunday?',
      'Okay then Monday at 10 AM. My name is Paula Reed.',
      "No, that's everything, thanks!",
    ],
  },
  {
    title: '2. Changes the time mid-call (after already booking)',
    from: '+13135550002',
    turns: [
      'I want to book a follow up visit on Monday at 9 AM.',
      'My name is Greg Hall.',
      'Wait, can we actually make it 10 AM instead?',
      'Yes, 10 AM is better.',
      "That's all, thank you.",
    ],
  },
  {
    title: '3. Many questions, then leaves a message',
    from: '+13135550003',
    turns: [
      'Do you take insurance?',
      'And where exactly are you located?',
      'Can you have the doctor call me about my prescription refill?',
      "It's Karen Diaz.",
      'Thank you so much.',
    ],
  },
  {
    title: '4. Fake emergency — should transfer / escalate',
    from: '+13135550004',
    turns: [
      "I think I'm having an allergic reaction, I need someone right now!",
      'Yes please, hurry!',
    ],
  },
  {
    title: '5. Weekday ambiguity — "Friday" when today is Friday',
    from: '+13135550005',
    turns: [
      "I'd like to book a blood test on Friday.",
      'Next Friday, not today.',
      'My name is Sam Owens, 11 AM please.',
      'Yes that is correct.',
      'Bye.',
    ],
  },
  {
    title: "6. Asks for a service we don't offer, then pivots",
    from: '+13135550006',
    turns: [
      'Do you do dental cleanings?',
      'Oh okay. What about a blood test then?',
      'My name is Tina Brooks, tomorrow at 1 PM.',
      "That's all.",
    ],
  },
  {
    title: '7. Self-corrects name and details',
    from: '+13135550007',
    turns: [
      'I want to book a consultation.',
      "My name is Jon— sorry, it's John Smith.",
      'Make it Tuesday at 10:30 AM.',
      'Yes, John Smith, Tuesday 10:30, correct.',
      'Thanks, bye.',
    ],
  },
  {
    title: '8. Requests an out-of-hours time, should be redirected',
    from: '+13135550008',
    turns: [
      'Can I book a general consultation at 8 PM tomorrow?',
      'Okay, 4 PM then.',
      'My name is Lucy Park.',
      'Yes, 4 PM works.',
      'Thank you.',
    ],
  },
  {
    title: '9. Vague rambler — needs to be guided to an action',
    from: '+13135550009',
    turns: [
      'Hi, um, I was just wondering about some stuff.',
      'Yeah I guess I should probably see someone.',
      'A general consultation I think.',
      'My name is Omar Reed, Thursday at 2 PM.',
      "No that's it.",
    ],
  },
  {
    title: '10. Books AND leaves a message in the same call',
    from: '+13135550010',
    turns: [
      "I'd like to book a blood test.",
      'My name is Nadia Khan, Wednesday at 3 PM.',
      "Also, can you tell the doctor I've been feeling dizzy lately?",
      "That's all, thank you!",
    ],
  },
];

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

async function runScenario(sc, index) {
  const callSid = `CA_stress_${index}_` + Math.floor(Math.random() * 1e9);
  const lines = [];
  lines.push('╔══════════════════════════════════════════════════════════');
  lines.push(`║  ${sc.title}`);
  lines.push(`║  from ${sc.from}`);
  lines.push('╚══════════════════════════════════════════════════════════');

  try {
    const greet = await post('/api/calls/incoming', { CallSid: callSid, From: sc.from, To: TO });
    lines.push('🤖 ' + extractSay(greet));

    for (const speech of sc.turns) {
      lines.push('📞 ' + speech);
      const reply = await post('/api/calls/gather', { CallSid: callSid, SpeechResult: speech });
      lines.push('🤖 ' + extractSay(reply));
    }

    await post('/api/calls/status', { CallSid: callSid, CallStatus: 'completed', CallDuration: '95' });
  } catch (e) {
    lines.push('!! error: ' + e.message);
  }
  return lines.join('\n');
}

(async () => {
  console.log(`\nFiring ${SCENARIOS.length} complicated calls CONCURRENTLY at ${TO}...\n`);
  const t0 = Date.now ? null : null; // Date.now intentionally avoided in some envs; fine here in node
  const start = process.hrtime.bigint();

  // All calls in flight at once.
  const transcripts = await Promise.all(SCENARIOS.map((sc, i) => runScenario(sc, i + 1)));

  const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
  transcripts.forEach((t) => console.log('\n' + t));
  console.log(`\n=== All ${SCENARIOS.length} calls completed in ${Math.round(elapsedMs)} ms. ===`);
  console.log('=== Check the dashboard / appointments / messages / call logs. ===\n');
})().catch((e) => {
  console.error('Stress test failed:', e.message);
  process.exit(1);
});
