const societyService = require('./society.service');
const { asyncHandler, sendSuccess, sendCreated } = require('../../utils');

const createSociety = asyncHandler(async (req, res) => {
  const society = await societyService.createSociety(req.body);
  return sendCreated(res, society, 'Society registered for RWA portal');
});

const listSocieties = asyncHandler(async (req, res) => {
  const societies = await societyService.listSocieties(req.query);
  return sendSuccess(res, societies, 'Societies fetched');
});

const getDashboard = asyncHandler(async (req, res) => {
  const dashboard = await societyService.getSocietyDashboard(req.params.id);
  return sendSuccess(res, dashboard, 'RWA society dashboard fetched');
});

const updateSociety = asyncHandler(async (req, res) => {
  const society = await societyService.updateSociety(req.params.id, req.body);
  return sendSuccess(res, society, 'Society settings updated');
});

module.exports = { createSociety, listSocieties, getDashboard, updateSociety };
