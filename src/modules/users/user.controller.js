const userService = require('./user.service');
const { asyncHandler, sendSuccess, sendCreated } = require('../../utils');

const getMe = asyncHandler(async (req, res) => {
  const profile = await userService.getProfile(req.user.id);
  return sendSuccess(res, profile, 'Profile fetched successfully');
});

const updateMe = asyncHandler(async (req, res) => {
  const updated = await userService.updateProfile(req.user.id, req.body);
  return sendSuccess(res, updated, 'Profile updated successfully');
});

const addVehicle = asyncHandler(async (req, res) => {
  const vehicle = await userService.addVehicle(req.user.id, req.body);
  return sendCreated(res, vehicle, 'Vehicle added successfully');
});

const getVehicles = asyncHandler(async (req, res) => {
  const vehicles = await userService.listVehicles(req.user.id);
  return sendSuccess(res, vehicles, 'Vehicles fetched successfully');
});

const submitKyc = asyncHandler(async (req, res) => {
  const record = await userService.submitKyc(req.user.id, req.body, req.ip);
  return sendCreated(res, record, 'KYC document submitted for verification');
});

const getKyc = asyncHandler(async (req, res) => {
  const records = await userService.listKyc(req.user.id);
  return sendSuccess(res, records, 'KYC records fetched successfully');
});

const deleteVehicle = asyncHandler(async (req, res) => {
  const result = await userService.deleteVehicle(req.user.id, req.params.id);
  return sendSuccess(res, result, 'Vehicle deleted successfully');
});

const getDevices = asyncHandler(async (req, res) => {
  const devices = await userService.listDevices(req.user.id);
  return sendSuccess(res, devices, 'Devices fetched successfully');
});

const removeDevice = asyncHandler(async (req, res) => {
  const result = await userService.removeDevice(req.user.id, req.params.deviceId);
  return sendSuccess(res, result, 'Device removed and session revoked');
});

const blockUser = asyncHandler(async (req, res) => {
  const record = await userService.blockUser(req.user.id, req.body);
  return sendCreated(res, record, 'User blocked');
});

const unblockUser = asyncHandler(async (req, res) => {
  const result = await userService.unblockUser(req.user.id, req.params.id);
  return sendSuccess(res, result, 'User unblocked');
});

const getBlocks = asyncHandler(async (req, res) => {
  const list = await userService.listBlockedUsers(req.user.id);
  return sendSuccess(res, list, 'Blocked users fetched');
});

const deleteMe = asyncHandler(async (req, res) => {
  const result = await userService.deleteAccount(req.user.id, req.ip);
  return sendSuccess(res, result, 'Account deleted and personal data anonymized');
});

module.exports = {
  getMe,
  updateMe,
  deleteMe,
  addVehicle,
  getVehicles,
  deleteVehicle,
  submitKyc,
  getKyc,
  getDevices,
  removeDevice,
  blockUser,
  unblockUser,
  getBlocks,
};
