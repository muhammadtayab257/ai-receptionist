const { DAYS_OF_WEEK } = require('./constants');

/**
 * Standard JSON success envelope.
 */
function success(res, data = null, message = 'OK', status = 200) {
  return res.status(status).json({ success: true, message, data });
}

/**
 * Standard JSON error envelope.
 */
function fail(res, message = 'Something went wrong', status = 400, details = null) {
  return res.status(status).json({ success: false, message, details });
}

/**
 * Wraps an async route handler so thrown errors flow to the Express error
 * middleware instead of crashing the process. Avoids try/catch in every route.
 */
function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

/**
 * Returns the current date/time pieces for a given IANA timezone, used both
 * to tell the AI "what time is it" and to decide if a business is open.
 */
function nowInTimezone(timezone = 'America/Detroit') {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  const parts = fmt.formatToParts(now).reduce((acc, p) => {
    acc[p.type] = p.value;
    return acc;
  }, {});

  // 24h minutes-of-day for "is open" comparisons
  const minutesFmt = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const [h, m] = minutesFmt.format(now).split(':').map((n) => parseInt(n, 10));

  return {
    weekday: parts.weekday, // e.g. "Wednesday"
    dayKey: (parts.weekday || '').toLowerCase(), // e.g. "wednesday"
    dateString: `${parts.weekday}, ${parts.month} ${parts.day}, ${parts.year}`,
    timeString: `${parts.hour}:${parts.minute} ${parts.dayPeriod}`,
    minutesOfDay: (Number.isNaN(h) ? 0 : h) * 60 + (Number.isNaN(m) ? 0 : m),
  };
}

/**
 * Today's date as 'YYYY-MM-DD' in the given timezone. en-CA conveniently
 * formats as ISO.
 */
function todayInTimezone(timezone = 'America/Detroit') {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date());
}

/**
 * Whitelist-validate an IANA timezone string before it is interpolated into a
 * SQL `AT TIME ZONE` clause. Falls back to America/Detroit.
 */
function safeTimezone(timezone) {
  return typeof timezone === 'string' && /^[A-Za-z][A-Za-z0-9_+\-/]*$/.test(timezone)
    ? timezone
    : 'America/Detroit';
}

/**
 * Parse a time string like "9:00 AM", "17:00", or "14:00:00" into minutes
 * since midnight. Seconds are accepted (and ignored). Returns null if it can't
 * be parsed.
 */
function timeToMinutes(value) {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim().toUpperCase();
  const match = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/);
  if (!match) return null;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const meridiem = match[3];
  if (meridiem === 'PM' && hours < 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

/**
 * Given a working_hours JSON object and the current timezone, decide whether
 * the business is open right now.
 *
 * working_hours shape (per day):
 *   { monday: { open: true, start: "9:00 AM", end: "5:00 PM" }, ... }
 */
function isBusinessOpen(workingHours, timezone = 'America/Detroit') {
  if (!workingHours || typeof workingHours !== 'object') return false;
  const { dayKey, minutesOfDay } = nowInTimezone(timezone);
  const today = workingHours[dayKey];
  if (!today || today.open === false || !today.start || !today.end) return false;
  const start = timeToMinutes(today.start);
  const end = timeToMinutes(today.end);
  if (start === null || end === null) return false;
  return minutesOfDay >= start && minutesOfDay < end;
}

/**
 * Turn the working_hours object into a human/AI readable multi-line string.
 */
function formatHours(workingHours) {
  if (!workingHours) return 'Not specified';
  return DAYS_OF_WEEK.map((day) => {
    const label = day.charAt(0).toUpperCase() + day.slice(1);
    const h = workingHours[day];
    if (!h || h.open === false) return `${label}: Closed`;
    return `${label}: ${h.start} - ${h.end}`;
  }).join('\n');
}

module.exports = {
  success,
  fail,
  asyncHandler,
  nowInTimezone,
  todayInTimezone,
  safeTimezone,
  timeToMinutes,
  isBusinessOpen,
  formatHours,
};
