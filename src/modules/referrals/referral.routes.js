const express = require('express');
const { authenticate, validate } = require('../../middlewares');
const { applyReferralSchema, hostIdParamSchema } = require('./referral.validator');
const referralController = require('./referral.controller');

const router = express.Router();

router.get('/badges/:hostId', validate(hostIdParamSchema), referralController.getHostBadges);

router.use(authenticate);
router.get('/me', referralController.getMe);
router.post('/apply', validate(applyReferralSchema), referralController.applyCode);

module.exports = router;
