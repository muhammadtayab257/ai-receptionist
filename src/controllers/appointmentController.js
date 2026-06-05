const { Op } = require('sequelize');
const { Appointment, BusinessProfile } = require('../models');
const appointmentService = require('../services/appointmentService');
const { APPOINTMENT_STATUS } = require('../utils/constants');
const { success, fail, asyncHandler } = require('../utils/helpers');

/**
 * GET /api/appointments
 * Query: ?status=&date=&from=&to=&page=&limit=
 */
const list = asyncHandler(async (req, res) => {
  const { status, date, from, to } = req.query;
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);

  const where = { business_id: req.businessId };
  if (status && APPOINTMENT_STATUS.includes(status)) where.status = status;
  if (date) {
    where.appointment_date = date;
  } else if (from || to) {
    where.appointment_date = {};
    if (from) where.appointment_date[Op.gte] = from;
    if (to) where.appointment_date[Op.lte] = to;
  }

  const { rows, count } = await Appointment.findAndCountAll({
    where,
    order: [
      ['appointment_date', 'ASC'],
      ['appointment_time', 'ASC'],
    ],
    limit,
    offset: (page - 1) * limit,
  });

  return success(res, {
    appointments: rows,
    pagination: { page, limit, total: count, pages: Math.ceil(count / limit) },
  });
});

/**
 * GET /api/appointments/:id
 */
const getOne = asyncHandler(async (req, res) => {
  const appt = await Appointment.findOne({
    where: { id: req.params.id, business_id: req.businessId },
  });
  if (!appt) return fail(res, 'Appointment not found', 404);
  return success(res, { appointment: appt });
});

/**
 * PUT /api/appointments/:id
 * Update status and/or reschedule. Reschedules re-check availability.
 */
const update = asyncHandler(async (req, res) => {
  const appt = await Appointment.findOne({
    where: { id: req.params.id, business_id: req.businessId },
  });
  if (!appt) return fail(res, 'Appointment not found', 404);

  const { status, appointment_date, appointment_time, notes, caller_name, caller_phone, service } = req.body;

  if (status !== undefined) {
    if (!APPOINTMENT_STATUS.includes(status)) return fail(res, 'Invalid status', 422);
    appt.status = status;
  }

  // If date or time changes, validate the new slot is free.
  const newDate = appointment_date || appt.appointment_date;
  const newTime = appointment_time
    ? appointmentService.normalizeTime(appointment_time) || appt.appointment_time
    : appt.appointment_time;

  if (appointment_date !== undefined || appointment_time !== undefined) {
    const profile = await BusinessProfile.findOne({ where: { business_id: req.businessId } });
    const duration = appointmentService.getServiceDuration(profile, service || appt.service);
    const free = await appointmentService.isSlotAvailable(
      profile,
      req.businessId,
      newDate,
      newTime,
      duration,
      appt.id
    );
    if (!free) return fail(res, 'That time slot is already booked', 409);
    appt.appointment_date = newDate;
    appt.appointment_time = newTime;
  }

  if (notes !== undefined) appt.notes = notes;
  if (caller_name !== undefined) appt.caller_name = caller_name;
  if (caller_phone !== undefined) appt.caller_phone = caller_phone;
  if (service !== undefined) appt.service = service;

  await appt.save();
  return success(res, { appointment: appt }, 'Appointment updated');
});

/**
 * DELETE /api/appointments/:id
 */
const remove = asyncHandler(async (req, res) => {
  const deleted = await Appointment.destroy({
    where: { id: req.params.id, business_id: req.businessId },
  });
  if (!deleted) return fail(res, 'Appointment not found', 404);
  return success(res, null, 'Appointment deleted');
});

module.exports = { list, getOne, update, remove };
