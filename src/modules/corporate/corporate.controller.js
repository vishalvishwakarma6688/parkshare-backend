const corporateService = require('./corporate.service');
const { asyncHandler, sendSuccess, sendCreated } = require('../../utils');

const createAccount = asyncHandler(async (req, res) => {
  const account = await corporateService.createAccount(req.body);
  return sendCreated(res, account, 'Corporate account created');
});

const listAccounts = asyncHandler(async (_req, res) => {
  const accounts = await corporateService.listAccounts();
  return sendSuccess(res, accounts, 'Corporate accounts fetched');
});

const getAccount = asyncHandler(async (req, res) => {
  const account = await corporateService.getAccount(req.params.id);
  return sendSuccess(res, account, 'Corporate account details fetched');
});

const addMember = asyncHandler(async (req, res) => {
  const member = await corporateService.addMember(req.params.id, req.body);
  return sendCreated(res, member, 'Employee added to corporate plan');
});

module.exports = { createAccount, listAccounts, getAccount, addMember };
