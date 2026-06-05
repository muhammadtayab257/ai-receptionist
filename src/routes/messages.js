const express = require('express');
const messageController = require('../controllers/messageController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

router.get('/', messageController.list);
router.put('/:id/read', messageController.markRead);

module.exports = router;
