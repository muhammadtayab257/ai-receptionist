const express = require('express');
const callLogController = require('../controllers/callLogController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

router.get('/', callLogController.list);
router.get('/:id', callLogController.getOne);

module.exports = router;
