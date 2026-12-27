const express = require('express');
const { authenticate, validate } = require('../../middlewares');
const { createPassSchema, passIdParamSchema, updatePassSchema } = require('./pass.validator');
const passController = require('./pass.controller');

const router = express.Router();

router.use(authenticate);

router.post('/', validate(createPassSchema), passController.createPass);
router.get('/mine', passController.listMyPasses);
router.get('/:id', validate(passIdParamSchema), passController.getPassById);
router.patch('/:id', validate(updatePassSchema), passController.updatePass);
router.post('/:id/cancel', validate(passIdParamSchema), passController.cancelPass);

module.exports = router;
