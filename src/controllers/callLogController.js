const { Op } = require('sequelize');
const { CallLog } = require('../models');
const { CALL_INTENT } = require('../utils/constants');
const { success, fail, asyncHandler } = require('../utils/helpers');

/**
 * GET /api/call-logs
 * Query: ?intent=&from=&to=&page=&limit=
 */
const list = asyncHandler(async (req, res) => {
  const { intent, from, to } = req.query;
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);

  const where = { business_id: req.businessId };
  if (intent && CALL_INTENT.includes(intent)) where.intent = intent;
  if (from || to) {
    where.created_at = {};
    if (from) where.created_at[Op.gte] = new Date(from);
    if (to) {
      // Make `to` inclusive of the whole day.
      const end = new Date(to);
      end.setHours(23, 59, 59, 999);
      where.created_at[Op.lte] = end;
    }
  }

  const { rows, count } = await CallLog.findAndCountAll({
    where,
    order: [['created_at', 'DESC']],
    limit,
    offset: (page - 1) * limit,
  });

  return success(res, {
    callLogs: rows,
    pagination: { page, limit, total: count, pages: Math.ceil(count / limit) },
  });
});

/**
 * GET /api/call-logs/:id  (includes full transcript)
 */
const getOne = asyncHandler(async (req, res) => {
  const log = await CallLog.findOne({
    where: { id: req.params.id, business_id: req.businessId },
  });
  if (!log) return fail(res, 'Call log not found', 404);
  return success(res, { callLog: log });
});

module.exports = { list, getOne };
