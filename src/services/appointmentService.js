const { Appointment } = require('../models');
const { timeToMinutes } = require('../utils/helpers');

const DEFAULT_DURATION_MINS = 30;

/**
 * Look up how long a service takes from the business profile. Falls back to a
 * sensible default when the service isn't found or has no duration.
 */
function getServiceDuration(profile, serviceName) {
  if (!serviceName || !profile || !Array.isArray(profile.services)) return DEFAULT_DURATION_MINS;
  const match = profile.services.find(
    (s) => s.name && s.name.toLowerCase() === String(serviceName).toLowerCase()
  );
  const mins = match && (match.duration_mins || match.duration);
  return Number.isFinite(mins) && mins > 0 ? mins : DEFAULT_DURATION_MINS;
}

/**
 * Normalize a date into 'YYYY-MM-DD'. Accepts ISO already, or a few common
 * shapes. Returns null when it cannot be confidently parsed.
 */
function normalizeDate(value) {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();

  // Already ISO (YYYY-MM-DD)
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  // Anything Date can parse (e.g. "June 10, 2026", "06/10/2026")
  const d = new Date(trimmed);
  if (!Number.isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  return null;
}

/**
 * Normalize a time into 'HH:MM:SS' (24h) for the TIME column. Accepts
 * "15:30", "3:30 PM", "3 PM", etc. Returns null when unparseable.
 */
function normalizeTime(value) {
  if (!value || typeof value !== 'string') return null;
  let v = value.trim();
  // Allow "3 PM" -> "3:00 PM" so timeToMinutes can read it.
  if (/^\d{1,2}\s*(AM|PM)$/i.test(v)) v = v.replace(/\s*(AM|PM)/i, ':00 $1');

  const mins = timeToMinutes(v);
  if (mins === null) return null;
  const h = String(Math.floor(mins / 60)).padStart(2, '0');
  const m = String(mins % 60).padStart(2, '0');
  return `${h}:${m}:00`;
}

/**
 * Is the requested slot free? Compares against existing 'booked' appointments
 * on the same day using each appointment's service duration to detect overlap.
 *
 * @returns {Promise<boolean>} true if available
 */
async function isSlotAvailable(profile, businessId, date, timeHHMMSS, durationMins, excludeId = null) {
  const start = timeToMinutes(timeHHMMSS);
  if (start === null) return false;
  const end = start + durationMins;

  const sameDay = await Appointment.findAll({
    where: { business_id: businessId, appointment_date: date, status: 'booked' },
  });

  for (const appt of sameDay) {
    if (excludeId && appt.id === excludeId) continue;
    const eStart = timeToMinutes(appt.appointment_time);
    if (eStart === null) continue;
    const eDur = getServiceDuration(profile, appt.service);
    const eEnd = eStart + eDur;
    // Overlap if the two [start,end) ranges intersect.
    if (start < eEnd && eStart < end) return false;
  }
  return true;
}

/**
 * Persist an appointment after validating the slot. Lower-level helper used by
 * both the AI call flow and (later) the REST API.
 *
 * @returns {{status:'booked'|'unavailable'|'invalid', appointment?, reason?}}
 */
async function createAppointment(business, profile, { caller_name, caller_phone, service, date, time, notes }) {
  const isoDate = normalizeDate(date);
  const isoTime = normalizeTime(time);

  if (!isoDate || !isoTime) {
    return { status: 'invalid', reason: 'Could not understand the requested date or time.' };
  }

  const duration = getServiceDuration(profile, service);
  const available = await isSlotAvailable(profile, business.id, isoDate, isoTime, duration);
  if (!available) {
    return { status: 'unavailable', reason: 'That time slot is already booked.' };
  }

  const appointment = await Appointment.create({
    business_id: business.id,
    caller_name: caller_name || null,
    caller_phone: caller_phone || null,
    service: service || null,
    appointment_date: isoDate,
    appointment_time: isoTime,
    notes: notes || null,
    status: 'booked',
  });

  return { status: 'booked', appointment };
}

/**
 * Convenience wrapper that books straight from the AI's `data` object during a
 * live call, filling the caller phone from the Twilio caller id when missing.
 */
async function bookFromAi(business, profile, data = {}, fallbackPhone = null) {
  return createAppointment(business, profile, {
    caller_name: data.caller_name,
    caller_phone: data.caller_phone || fallbackPhone,
    service: data.service,
    date: data.date,
    time: data.time,
    notes: data.message || null,
  });
}

module.exports = {
  getServiceDuration,
  normalizeDate,
  normalizeTime,
  isSlotAvailable,
  createAppointment,
  bookFromAi,
  DEFAULT_DURATION_MINS,
};
