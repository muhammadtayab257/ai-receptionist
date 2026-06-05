const express = require('express');
const voiceController = require('../controllers/voiceController');

const router = express.Router();

// Open endpoint used by the standalone /softphone page.
router.get('/token', voiceController.getToken);

module.exports = router;
