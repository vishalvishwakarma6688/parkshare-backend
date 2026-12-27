const express = require('express');
const { authenticate, authorize, validate } = require('../../middlewares');
const { ADMIN_ROLES } = require('../../constants');
const { createSocietySchema, updateQuotaSchema, idParamSchema } = require('./society.validator');
const societyController = require('./society.controller');

const router = express.Router();

router.get('/', societyController.listSocieties);
router.get('/:id/dashboard', authenticate, validate(idParamSchema), societyController.getDashboard);
router.post('/', authenticate, authorize(...ADMIN_ROLES), validate(createSocietySchema), societyController.createSociety);
router.patch('/:id', authenticate, authorize(...ADMIN_ROLES), validate(updateQuotaSchema), societyController.updateSociety);

module.exports = router;
