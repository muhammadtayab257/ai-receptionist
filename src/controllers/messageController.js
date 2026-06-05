const { Message } = require('../models');
const { success, fail, asyncHandler } = require('../utils/helpers');

/**
 * GET /api/messages
 * Query: ?is_read=true|false&page=&limit=
 */
const list = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);

  const where = { business_id: req.businessId };
  if (req.query.is_read === 'true') where.is_read = true;
  if (req.query.is_read === 'false') where.is_read = false;

  const { rows, count } = await Message.findAndCountAll({
    where,
    order: [['created_at', 'DESC']],
    limit,
    offset: (page - 1) * limit,
  });

  return success(res, {
    messages: rows,
    pagination: { page, limit, total: count, pages: Math.ceil(count / limit) },
  });
});

/**
 * PUT /api/messages/:id/read  (toggle/mark as read)
 */
const markRead = asyncHandler(async (req, res) => {
  const message = await Message.findOne({
    where: { id: req.params.id, business_id: req.businessId },
  });
  if (!message) return fail(res, 'Message not found', 404);

  // Default to marking read; allow explicit { is_read: false } to undo.
  message.is_read = req.body.is_read === false ? false : true;
  await message.save();
  return success(res, { message }, 'Message updated');
});

module.exports = { list, markRead };
