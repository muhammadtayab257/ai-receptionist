const { Business, BusinessProfile, CallLog, Message } = require('../models');
const config = require('../config/config');
const aiService = require('../services/aiService');
const twilioService = require('../services/twilioService');
const appointmentService = require('../services/appointmentService');
const notificationService = require('../services/notificationService');
const { isBusinessOpen } = require('../utils/helpers');

/**
 * In-memory store of live call conversations, keyed by Twilio CallSid.
 * Calls are short-lived so this is fine for the MVP. (If the backend is
 * restarted mid-call the conversation resets gracefully.)
 *
 * Shape: { businessId, profile, business, history: [], callLogId, callerPhone, intent }
 */
const sessions = new Map();

/**
 * Map a Groq action to the call_logs.intent enum.
 */
function actionToIntent(action) {
  switch (action) {
    case 'BOOK':
      return 'appointment';
    case 'MESSAGE':
      return 'message';
    case 'TRANSFER':
      return 'transferred';
    default:
      return 'question';
  }
}

/**
 * Send TwiML back to Twilio with the correct content type.
 */
function sendTwiml(res, twiml) {
  res.type('text/xml').send(twiml);
}

/**
 * POST /api/calls/incoming
 * First webhook Twilio hits when a call arrives. Identifies the business by
 * the dialed number, greets the caller, and starts listening.
 */
async function incoming(req, res) {
  const { CallSid, From } = req.body;
  // Real calls carry the dialed number in `To`. Browser-softphone calls don't,
  // so fall back to our configured number (which maps to the demo business).
  const To = req.body.To || config.twilio.phoneNumber;
  console.log(`[call] incoming sid=${CallSid} from=${From} to=${To}`);

  try {
    const business = await Business.findOne({
      where: { twilio_number: To },
      include: [{ model: BusinessProfile, as: 'profile' }],
    });

    if (!business || !business.is_active) {
      return sendTwiml(
        res,
        twilioService.sayAndHangup(
          'Thank you for calling. This number is not currently in service. Goodbye.'
        )
      );
    }

    const profile = business.profile || (await BusinessProfile.findOne({ where: { business_id: business.id } }));
    const open = isBusinessOpen(profile?.working_hours, business.timezone);

    // Persist a call log up front so the call shows in the dashboard even if
    // it drops early. Duration/intent get finalized on the status callback.
    const callLog = await CallLog.create({
      business_id: business.id,
      caller_phone: From,
      call_sid: CallSid,
      transcript: [],
      resolved: false,
    });

    // Keep the greeting short and natural — like a real receptionist picking
    // up. We never read out the full week's hours here; the AI knows them and
    // will share them only if the caller actually asks.
    let greeting =
      profile?.welcome_message ||
      `Thank you for calling ${business.business_name}. How can I help you today?`;

    if (!open) {
      greeting = `Thank you for calling ${business.business_name}. We're currently closed, but I can still help you book an appointment or take a message. How can I help you today?`;
    }

    // Feed the business's service names to the speech recognizer as hints —
    // helps it pick out "blood test", "consultation", etc. even in noise.
    const serviceHints = Array.isArray(profile?.services)
      ? profile.services.map((s) => s && s.name).filter(Boolean)
      : [];

    sessions.set(CallSid, {
      businessId: business.id,
      business,
      profile,
      callLogId: callLog.id,
      callerPhone: From,
      intent: 'question',
      hints: serviceHints,
      misses: 0,
      history: [{ role: 'assistant', content: greeting }],
    });

    return sendTwiml(res, twilioService.gatherSpeech(greeting, { hints: serviceHints }));
  } catch (err) {
    console.error('[call] incoming error:', err);
    return sendTwiml(
      res,
      twilioService.sayAndHangup('Sorry, we are experiencing technical difficulties. Please call back later.')
    );
  }
}

/**
 * POST /api/calls/gather
 * Called after each chunk of caller speech. Runs one AI turn and responds.
 */
async function gather(req, res) {
  const { CallSid, SpeechResult } = req.body;
  const session = sessions.get(CallSid);

  // Lost session (e.g. server restarted) — re-prompt politely.
  if (!session) {
    return sendTwiml(
      res,
      twilioService.gatherSpeech('Sorry, I missed that. How can I help you today?')
    );
  }

  // No speech detected — re-prompt, but escalate if it keeps happening so a
  // noisy line doesn't trap the caller in an endless "please repeat" loop.
  if (!SpeechResult || !SpeechResult.trim()) {
    session.misses = (session.misses || 0) + 1;
    if (session.misses >= 2) {
      session.misses = 0;
      return sendTwiml(
        res,
        twilioService.gatherSpeech(
          "I'm having trouble hearing you — there may be some background noise. If it's easier, tell me your name and message and I'll have someone call you back.",
          { hints: session.hints }
        )
      );
    }
    return sendTwiml(
      res,
      twilioService.gatherSpeech("I'm sorry, I didn't catch that. Could you please repeat it?", {
        hints: session.hints,
      })
    );
  }

  // Heard them clearly — reset the miss counter.
  session.misses = 0;

  try {
    session.history.push({ role: 'user', content: SpeechResult.trim() });

    const ai = await aiService.getResponse(session.business, session.profile, session.history);
    session.history.push({ role: 'assistant', content: ai.response });

    // Intent is "sticky": once a call has a meaningful outcome (booking,
    // message, transfer), a later closing/small-talk turn shouldn't downgrade
    // it back to a plain question.
    const turnIntent = actionToIntent(ai.action);
    if (turnIntent !== 'question' || session.intent === 'question') {
      session.intent = turnIntent;
    }

    // Keep the persisted transcript current as the conversation progresses.
    await CallLog.update(
      { transcript: session.history, intent: session.intent },
      { where: { id: session.callLogId } }
    );

    switch (ai.action) {
      case 'END': {
        await finalizeResolved(session, true);
        return sendTwiml(res, twilioService.sayAndHangup(ai.response));
      }

      case 'TRANSFER': {
        const forwardTo =
          session.profile?.owner_notification_phone || session.business.phone_number || null;
        await finalizeResolved(session, true);
        return sendTwiml(res, twilioService.sayAndDial(ai.response, forwardTo));
      }

      case 'MESSAGE': {
        // Only save once we have actual message content, and at most once per
        // call — otherwise an early "can you take a message?" turn or a closing
        // turn would each write a junk/duplicate row.
        const text = ((ai.data && ai.data.message) || '').trim();
        if (text && !session.messageSaved) {
          const message = await Message.create({
            business_id: session.businessId,
            caller_name: (ai.data && ai.data.caller_name) || null,
            caller_phone: (ai.data && ai.data.caller_phone) || session.callerPhone,
            message_content: text,
          });
          session.messageSaved = true;
          // Fire-and-forget owner notification; never block the call on SMS.
          notificationService
            .notifyNewMessage(session.business, session.profile, message)
            .catch(() => {});
        }
        return sendTwiml(res, twilioService.gatherSpeech(ai.response));
      }

      case 'BOOK': {
        // Guard against duplicate bookings within one call — the AI sometimes
        // re-issues BOOK on a confirmation/closing turn. One appointment per
        // call is the right default for this MVP.
        if (session.booked) {
          return sendTwiml(res, twilioService.gatherSpeech(ai.response));
        }

        const result = await appointmentService.bookFromAi(
          session.business,
          session.profile,
          ai.data || {},
          session.callerPhone
        );

        if (result.status === 'booked') {
          session.booked = true;
          notificationService
            .notifyNewAppointment(session.business, session.profile, result.appointment)
            .catch(() => {});
          await finalizeResolved(session, true);
          // Speak the AI's confirmation, then let the caller add anything else.
          return sendTwiml(res, twilioService.gatherSpeech(ai.response));
        }

        if (result.status === 'unavailable') {
          const msg = 'I’m sorry, that time is already booked. What other day or time works for you?';
          session.history.push({ role: 'assistant', content: msg });
          return sendTwiml(res, twilioService.gatherSpeech(msg));
        }

        // invalid — couldn't parse date/time; re-ask using the AI's own wording.
        return sendTwiml(res, twilioService.gatherSpeech(ai.response));
      }

      case 'CONTINUE':
      default:
        return sendTwiml(res, twilioService.gatherSpeech(ai.response));
    }
  } catch (err) {
    console.error('[call] gather error:', err);
    return sendTwiml(
      res,
      twilioService.sayAndHangup('Sorry, something went wrong. Please call us back. Goodbye.')
    );
  }
}

/**
 * POST /api/calls/status
 * Twilio status callback. Finalizes duration when the call completes and
 * cleans up the in-memory session.
 */
async function status(req, res) {
  const { CallSid, CallStatus, CallDuration } = req.body;
  console.log(`[call] status sid=${CallSid} status=${CallStatus} duration=${CallDuration}`);

  const session = sessions.get(CallSid);
  try {
    if (session) {
      await CallLog.update(
        {
          call_duration: parseInt(CallDuration, 10) || 0,
          transcript: session.history,
          intent: session.intent,
        },
        { where: { id: session.callLogId } }
      );

      // Send the owner a wrap-up summary once the call truly ends.
      if (CallStatus === 'completed') {
        const callLog = await CallLog.findByPk(session.callLogId);
        if (callLog) {
          notificationService
            .sendCallSummary(session.business, session.profile, callLog)
            .catch(() => {});
        }
      }
    } else if (CallSid) {
      // Session already cleaned up; just record the duration.
      await CallLog.update(
        { call_duration: parseInt(CallDuration, 10) || 0 },
        { where: { call_sid: CallSid } }
      );
    }
  } catch (err) {
    console.error('[call] status error:', err);
  } finally {
    if (['completed', 'failed', 'busy', 'no-answer', 'canceled'].includes(CallStatus)) {
      sessions.delete(CallSid);
    }
  }

  return res.sendStatus(200);
}

/**
 * Mark the call log resolved (used when the AI ends or transfers the call).
 */
async function finalizeResolved(session, resolved) {
  try {
    await CallLog.update(
      { resolved, transcript: session.history, intent: session.intent },
      { where: { id: session.callLogId } }
    );
  } catch (err) {
    console.error('[call] finalize error:', err);
  }
}

module.exports = { incoming, gather, status, sessions };
