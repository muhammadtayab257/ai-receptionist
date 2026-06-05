const express = require('express');
const businessController = require('../controllers/businessController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// Every business route requires a logged-in business.
router.use(authenticate);

router.get('/profile', businessController.getProfile);
router.put('/profile', businessController.updateProfile);
router.put('/hours', businessController.updateHours);
router.put('/services', businessController.updateServices);
router.put('/faqs', businessController.updateFaqs);
router.post('/provision-number', businessController.provisionNumber);

module.exports = router;
