const express = require('express');
const callController = require('../controllers/callController');

const router = express.Router();

// Twilio posts application/x-www-form-urlencoded to these webhooks.
// No JWT auth here — these are public Twilio endpoints. (Twilio request
// signature validation can be added before production.)
router.post('/incoming', callController.incoming);
router.post('/gather', callController.gather);
router.post('/status', callController.status);

module.exports = router;
