const express = require('express');
const { authenticate, validate } = require('../../middlewares');
const {
  updateProfileSchema,
  addVehicleSchema,
  submitKycSchema,
  blockUserSchema,
  uuidParamSchema,
  deviceIdParamSchema,
} = require('./user.validator');
const userController = require('./user.controller');

const router = express.Router();

router.use(authenticate);

router.get('/', userController.getMe);
router.put('/', validate(updateProfileSchema), userController.updateMe);
router.delete('/', userController.deleteMe);

router.post('/vehicles', validate(addVehicleSchema), userController.addVehicle);
router.get('/vehicles', userController.getVehicles);
router.delete('/vehicles/:id', validate(uuidParamSchema), userController.deleteVehicle);

router.post('/kyc', validate(submitKycSchema), userController.submitKyc);
router.get('/kyc', userController.getKyc);

router.get('/devices', userController.getDevices);
router.delete('/devices/:deviceId', validate(deviceIdParamSchema), userController.removeDevice);

router.get('/blocks', userController.getBlocks);
router.post('/blocks', validate(blockUserSchema), userController.blockUser);
router.delete('/blocks/:id', validate(uuidParamSchema), userController.unblockUser);

module.exports = router;
