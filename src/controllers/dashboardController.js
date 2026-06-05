const { Op, QueryTypes } = require('sequelize');
const { sequelize, Business, CallLog, Appointment, Message } = require('../models');
const { success, asyncHandler, todayInTimezone, safeTimezone } = require('../utils/helpers');

/**
 * Resolve the business timezone for "today" calculations.
 */
async function getTimezone(businessId) {
  const business = await Business.findByPk(businessId, { attributes: ['timezone'] });
  return safeTimezone(business?.timezone);
}

/**
 * GET /api/dashboard/stats
 * Top-of-dashboard numbers plus a 7-day call volume series for the bar chart.
 */
const stats = asyncHandler(async (req, res) => {
  const businessId = req.businessId;
  const tz = await getTimezone(businessId);
  const today = todayInTimezone(tz);

  // Today's call counts (total + unresolved/"missed"), evaluated in the
  // business timezone via Postgres AT TIME ZONE.
  const [callRow] = await sequelize.query(
    `SELECT
        COUNT(*)::int AS total_calls,
        COUNT(*) FILTER (WHERE resolved = false)::int AS missed_calls
     FROM call_logs
     WHERE business_id = :businessId
       AND (created_at AT TIME ZONE :tz)::date = (now() AT TIME ZONE :tz)::date`,
    { replacements: { businessId, tz }, type: QueryTypes.SELECT }
  );

  const appointmentsToday = await Appointment.count({
    where: { business_id: businessId, appointment_date: today, status: 'booked' },
  });

  const unreadMessages = await Message.count({
    where: { business_id: businessId, is_read: false },
  });

  // 7-day call volume (today and the previous 6 days), zero-filled.
  const rows = await sequelize.query(
    `SELECT (created_at AT TIME ZONE :tz)::date AS day, COUNT(*)::int AS count
       FROM call_logs
      WHERE business_id = :businessId
        AND (created_at AT TIME ZONE :tz)::date >= ((now() AT TIME ZONE :tz)::date - INTERVAL '6 days')
      GROUP BY day
      ORDER BY day`,
    { replacements: { businessId, tz }, type: QueryTypes.SELECT }
  );

  const counts = new Map(rows.map((r) => [String(r.day), r.count]));
  const weekly = [];
  const base = new Date(`${today}T00:00:00Z`);
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(base);
    d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    weekly.push({ date: key, count: counts.get(key) || 0 });
  }

  return success(res, {
    totalCallsToday: callRow.total_calls || 0,
    appointmentsToday,
    missedCalls: callRow.missed_calls || 0,
    unreadMessages,
    weeklyCalls: weekly,
  });
});

/**
 * GET /api/dashboard/today
 * Recent calls and upcoming appointments for the dashboard lists.
 */
const today = asyncHandler(async (req, res) => {
  const businessId = req.businessId;
  const tz = await getTimezone(businessId);
  const todayStr = todayInTimezone(tz);

  const recentCalls = await CallLog.findAll({
    where: { business_id: businessId },
    attributes: { exclude: ['transcript'] }, // keep the payload light
    order: [['created_at', 'DESC']],
    limit: 5,
  });

  const upcomingAppointments = await Appointment.findAll({
    where: {
      business_id: businessId,
      status: 'booked',
      appointment_date: { [Op.gte]: todayStr },
    },
    order: [
      ['appointment_date', 'ASC'],
      ['appointment_time', 'ASC'],
    ],
    limit: 5,
  });

  return success(res, { recentCalls, upcomingAppointments });
});

module.exports = { stats, today };
