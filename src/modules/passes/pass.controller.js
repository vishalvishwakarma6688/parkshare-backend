const passService = require('./pass.service');
const { asyncHandler, sendSuccess, sendCreated } = require('../../utils');

const createPass = asyncHandler(async (req, res) => {
  const data = await passService.createMonthlyPass(req.user.id, req.body, req.ip);
  return sendCreated(res, data, 'Monthly pass created successfully');
});

const listMyPasses = asyncHandler(async (req, res) => {
  const passes = await passService.listMyPasses(req.user.id);
  return sendSuccess(res, passes, 'Monthly passes fetched');
});

const getPassById = asyncHandler(async (req, res) => {
  const pass = await passService.getPassById(req.params.id, req.user.id);
  return sendSuccess(res, pass, 'Monthly pass details fetched');
});

const updatePass = asyncHandler(async (req, res) => {
  const pass = await passService.updatePass(req.params.id, req.user.id, req.body);
  return sendSuccess(res, pass, 'Monthly pass updated');
});

const cancelPass = asyncHandler(async (req, res) => {
  const pass = await passService.cancelPass(req.params.id, req.user.id);
  return sendSuccess(res, pass, 'Monthly pass cancelled');
});

module.exports = { createPass, listMyPasses, getPassById, updatePass, cancelPass };
