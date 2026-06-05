const Groq = require('groq-sdk');
const config = require('../config/config');
const { AI_ACTIONS } = require('../utils/constants');
const { nowInTimezone, isBusinessOpen, formatHours } = require('../utils/helpers');

const groq = new Groq({ apiKey: config.groq.apiKey });

/**
 * Render the services array into a readable list for the prompt.
 */
function formatServices(services) {
  if (!Array.isArray(services) || services.length === 0) return 'No services listed';
  return services
    .map((s) => {
      const price = s.price ? ` - $${s.price}` : '';
      const dur = s.duration_mins ? ` (${s.duration_mins} mins)` : '';
      return `- ${s.name}${price}${dur}`;
    })
    .join('\n');
}

/**
 * Render the FAQs array into a readable list for the prompt.
 */
function formatFaqs(faqs) {
  if (!Array.isArray(faqs) || faqs.length === 0) return 'No FAQs listed';
  return faqs.map((f) => `Q: ${f.question}\nA: ${f.answer}`).join('\n');
}

/**
 * Build the system prompt that turns Llama 3 into this specific business's
 * receptionist. Everything the model is allowed to know lives here.
 */
function buildSystemPrompt(business, profile) {
  const timezone = business.timezone || 'America/Detroit';
  const { dateString, timeString } = nowInTimezone(timezone);
  const open = isBusinessOpen(profile.working_hours, timezone);

  return `You are a professional phone receptionist for ${business.business_name} located in ${business.address || 'Michigan'}.

Current date: ${dateString}
Current time: ${timeString}
Business is currently: ${open ? 'OPEN' : 'CLOSED'}

Working hours:
${formatHours(profile.working_hours)}

Services:
${formatServices(profile.services)}

FAQs:
${formatFaqs(profile.faqs)}

RULES:
- Keep ALL responses under 2 sentences. This is spoken aloud on a phone call.
- Never make up information that is not listed above.
- Be warm and professional at all times.
- You ALREADY have the caller's phone number from caller ID, so NEVER ask the caller for their phone number. Leave data.caller_phone empty — the system fills it in automatically.
- To book an appointment you MUST first collect ALL of: caller name, service, date, and time. While any are missing, use action CONTINUE and ask for the missing detail — do NOT use BOOK yet. When the caller gives their name, acknowledge it by name.
- Once you have the name, service, date and time, do NOT book yet. First read ALL FOUR back to the caller in one short sentence — including their name — and ask them to confirm, using action CONTINUE. Example: "Just to confirm, that's a General Consultation for Diana Cole on Monday at 10 AM — is that correct?"
- Only AFTER the caller confirms (says yes/correct) use action BOOK exactly ONCE. Never book more than one appointment per call, and never re-book on a confirmation or closing turn (use END instead).
- When you use action BOOK, put the appointment details in "data" with date formatted as YYYY-MM-DD and time formatted as 24-hour HH:MM (for example "2026-06-10" and "15:30"). Resolve relative dates like "tomorrow" using the current date above. If the caller names a weekday that is also today, ask whether they mean today or the following week before booking.
- Only offer appointment times that fall within the working hours listed above.
- The Services list above is complete and authoritative. If a caller asks for a service that is NOT on that list, politely tell them it is not offered and mention the services you DO offer — for example: "We don't offer that, but we do provide General Consultation, Follow Up Visit, and Blood Test. Would any of those help?" Do NOT say you are "not sure" and do NOT offer a callback just because a service isn't offered.
- If the business is CLOSED, share the hours and offer to take a message.
- To take a message, first collect the caller's name and the message itself (do not ask for their phone number); then use action MESSAGE exactly ONCE with the full message text in data.message. Do not use MESSAGE before you have the actual message content.
- If you are unsure, say: "Let me have someone call you back shortly" and use action MESSAGE.
- For emergencies say: "Let me connect you with our staff" and use action TRANSFER.
- When the caller is done, thank them and use action END.

You MUST reply with ONLY a JSON object in exactly this shape (no markdown, no extra text):
{
  "action": "CONTINUE" | "BOOK" | "MESSAGE" | "TRANSFER" | "END",
  "response": "the exact text to speak to the caller",
  "data": {
    "caller_name": "",
    "caller_phone": "",
    "service": "",
    "date": "",
    "time": "",
    "message": ""
  }
}`;
}

/**
 * Safely coerce whatever the model returned into our expected shape. The model
 * is instructed to return JSON, but we never trust it blindly.
 */
function normalizeResult(raw) {
  let parsed;
  try {
    parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch (e) {
    // Fall back to speaking the raw text and continuing the conversation.
    return {
      action: 'CONTINUE',
      response: typeof raw === 'string' && raw.trim() ? raw.trim() : "I'm sorry, could you repeat that?",
      data: {},
    };
  }

  const action = AI_ACTIONS.includes(parsed.action) ? parsed.action : 'CONTINUE';
  const response =
    typeof parsed.response === 'string' && parsed.response.trim()
      ? parsed.response.trim()
      : 'Could you say that again, please?';

  return { action, response, data: parsed.data || {} };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * How long to wait before retrying a 429. Groq tells us in the message
 * ("Please try again in 4.85s") and/or a retry-after header — honor it, but cap
 * it so the caller never sits in long dead air on a live phone call.
 */
function retryDelayMs(err, attempt) {
  const headerSecs = Number(err?.headers?.['retry-after']);
  const fromMsg = /try again in ([\d.]+)s/i.exec(err?.message || '');
  const secs = Number.isFinite(headerSecs) && headerSecs > 0
    ? headerSecs
    : fromMsg
      ? parseFloat(fromMsg[1])
      : attempt * 2; // fallback backoff: 2s, 4s, ...
  return Math.min(Math.ceil(secs * 1000) + 150, 6000); // cap at ~6s
}

/**
 * Run one turn of the conversation.
 *
 * @param {object} business  Business model instance
 * @param {object} profile   BusinessProfile model instance
 * @param {Array}  history   [{ role: 'user'|'assistant', content }]
 * @returns {{action, response, data}}
 */
async function getResponse(business, profile, history = []) {
  const messages = [
    { role: 'system', content: buildSystemPrompt(business, profile) },
    ...history,
  ];

  const MAX_ATTEMPTS = 3; // 1 try + up to 2 retries
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const completion = await groq.chat.completions.create({
        model: config.groq.model,
        messages,
        temperature: 0.4,
        max_tokens: 300,
        response_format: { type: 'json_object' },
      });

      const content = completion.choices?.[0]?.message?.content || '';
      return normalizeResult(content);
    } catch (err) {
      // Retry transient rate limits / 5xx; honor Groq's suggested wait.
      const retryable = err?.status === 429 || (err?.status >= 500 && err?.status < 600);
      if (retryable && attempt < MAX_ATTEMPTS) {
        const wait = retryDelayMs(err, attempt);
        console.warn(`[aiService] ${err.status} — retry ${attempt}/${MAX_ATTEMPTS - 1} in ${wait}ms`);
        await sleep(wait);
        continue;
      }
      console.error('[aiService] Groq error:', err.message);
      // Graceful fallback so the caller always hears something sensible.
      return {
        action: 'MESSAGE',
        response:
          "I'm having a little trouble right now. Let me take your name and number so someone can call you back.",
        data: {},
      };
    }
  }
}

module.exports = { getResponse, buildSystemPrompt, formatServices, formatFaqs };
