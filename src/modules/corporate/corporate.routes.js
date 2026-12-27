const express = require('express');
const { authenticate, authorize, validate } = require('../../middlewares');
const { ADMIN_ROLES } = require('../../constants');
const { createCorporateSchema, addMemberSchema, idParamSchema } = require('./corporate.validator');
const corporateController = require('./corporate.controller');

const router = express.Router();

router.use(authenticate, authorize(...ADMIN_ROLES));

router.post('/', validate(createCorporateSchema), corporateController.createAccount);
router.get('/', corporateController.listAccounts);
router.get('/:id', validate(idParamSchema), corporateController.getAccount);
router.post('/:id/members', validate(addMemberSchema), corporateController.addMember);

module.exports = router;
