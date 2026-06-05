const twilioService = require('./twilioService');

/**
 * All notifications are best-effort: an SMS failure must never break the live
 * call flow, so everything here swallows errors after logging them.
 */
async function safeSend(to, body, label) {
  if (!to) return null;
  try {
    const sid = await twilioService.sendSms(to, body);
    console.log(`[sms] ${label} -> ${to} (${sid})`);
    return sid;
  } catch (err) {
    console.error(`[sms] ${label} failed -> ${to}:`, err.message);
    return null;
  }
}

/**
 * Notify both the business owner and the caller that an appointment was booked.
 */
async function notifyNewAppointment(business, profile, appointment) {
  const when = `${appointment.appointment_date} at ${appointment.appointment_time}`;
  const ownerPhone = profile?.owner_notification_phone || business.phone_number;

  const ownerMsg =
    `New appointment at ${business.business_name}:\n` +
    `${appointment.caller_name || 'Caller'} (${appointment.caller_phone || 'no number'})\n` +
    `${appointment.service || 'Service'} on ${when}`;

  const callerMsg =
    `Your appointment with ${business.business_name} is confirmed for ${when}` +
    `${appointment.service ? ` (${appointment.service})` : ''}. See you then!`;

  await Promise.all([
    safeSend(ownerPhone, ownerMsg, 'appointment->owner'),
    safeSend(appointment.caller_phone, callerMsg, 'appointment->caller'),
  ]);
}

/**
 * Notify the owner that a caller left a message.
 */
async function notifyNewMessage(business, profile, message) {
  const ownerPhone = profile?.owner_notification_phone || business.phone_number;
  const body =
    `New message for ${business.business_name} from ` +
    `${message.caller_name || 'a caller'} (${message.caller_phone || 'no number'}):\n` +
    `"${message.message_content}"`;
  await safeSend(ownerPhone, body, 'message->owner');
}

/**
 * Send the owner a short summary once a call wraps up (AI flow Step 9).
 */
async function sendCallSummary(business, profile, callLog) {
  const ownerPhone = profile?.owner_notification_phone || business.phone_number;
  const turns = Array.isArray(callLog.transcript) ? callLog.transcript.length : 0;
  const body =
    `Call summary — ${business.business_name}\n` +
    `From: ${callLog.caller_phone || 'unknown'}\n` +
    `Intent: ${callLog.intent || 'n/a'} | ${turns} messages | ` +
    `${callLog.resolved ? 'resolved' : 'unresolved'}`;
  await safeSend(ownerPhone, body, 'summary->owner');
}

module.exports = { notifyNewAppointment, notifyNewMessage, sendCallSummary };
