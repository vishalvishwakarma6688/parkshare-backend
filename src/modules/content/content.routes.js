const express = require('express');
const contentController = require('./content.controller');

const router = express.Router();

router.get('/config', contentController.getPublicConfig);
router.get('/faq', contentController.getFaqs);
router.get('/policies', contentController.getPolicies);

module.exports = router;
