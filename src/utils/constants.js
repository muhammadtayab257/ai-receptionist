/**
 * Shared enums and constant values. Keeping these in one place means the
 * models, controllers and AI service all agree on the exact strings used.
 */
module.exports = {
  PLANS: ['trial', 'starter', 'growth', 'pro'],

  APPOINTMENT_STATUS: ['booked', 'cancelled', 'completed'],

  CALL_INTENT: ['appointment', 'question', 'message', 'transferred'],

  // Actions the Groq AI is allowed to return.
  AI_ACTIONS: ['CONTINUE', 'BOOK', 'MESSAGE', 'TRANSFER', 'END'],

  DEFAULT_TIMEZONE: 'America/Detroit',

  // Number of free calls a trial business gets before being asked to upgrade.
  TRIAL_CALL_LIMIT: 50,

  DAYS_OF_WEEK: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
};
