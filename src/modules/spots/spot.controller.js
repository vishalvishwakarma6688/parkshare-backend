const spotService = require('./spot.service');
const { asyncHandler, sendSuccess, sendCreated, sendPaginated, sendResponse } = require('../../utils');
const { HTTP_STATUS } = require('../../constants');

const createSpot = asyncHandler(async (req, res) => {
  const spot = await spotService.createSpot(req.user.id, req.body, req.ip);
  return sendCreated(res, spot, 'Parking spot submitted for approval');
});

const searchSpots = asyncHandler(async (req, res) => {
  const { items, pagination } = await spotService.searchSpots(req.query);
  return sendPaginated(res, items, pagination, 'Nearby parking spots fetched');
});

const getMySpots = asyncHandler(async (req, res) => {
  const { items, pagination } = await spotService.listHostSpots(req.user.id, req.query);
  return sendPaginated(res, items, pagination, 'Your parking spots fetched');
});

const getSpotById = asyncHandler(async (req, res) => {
  const spot = await spotService.getSpotById(req.params.id, req.user || null);
  return sendSuccess(res, spot, 'Spot details fetched');
});

const updateSpot = asyncHandler(async (req, res) => {
  const spot = await spotService.updateSpot(req.params.id, req.user.id, req.body);
  return sendSuccess(res, spot, 'Spot updated successfully');
});

const setAvailability = asyncHandler(async (req, res) => {
  const slots = await spotService.setAvailability(req.params.id, req.user.id, req.body.slots);
  return sendSuccess(res, slots, 'Spot availability updated');
});

const addBlackout = asyncHandler(async (req, res) => {
  const blackout = await spotService.addBlackout(req.params.id, req.user.id, req.body);
  return sendCreated(res, blackout, 'Blackout window added');
});

const getSuggestedPrice = asyncHandler(async (req, res) => {
  const suggestion = await spotService.getSuggestedPrice(req.query);
  return sendSuccess(res, suggestion, 'Suggested price range calculated');
});

const getHostDashboard = asyncHandler(async (req, res) => {
  const dashboard = await spotService.getHostDashboard(req.user.id);
  return sendSuccess(res, dashboard, 'Host dashboard fetched');
});

const getHostAnalytics = asyncHandler(async (req, res) => {
  const analytics = await spotService.getHostAnalytics(req.user.id);
  return sendSuccess(res, analytics, 'Host analytics fetched');
});

const getSpotCalendar = asyncHandler(async (req, res) => {
  const calendar = await spotService.getSpotCalendar(req.params.id, req.user.id, req.query);
  return sendSuccess(res, calendar, 'Spot calendar fetched');
});

const getSpotReviews = asyncHandler(async (req, res) => {
  const { items, pagination, ratingSummary } = await spotService.listSpotReviews(req.params.id, req.query);
  return sendResponse(res, {
    statusCode: HTTP_STATUS.OK,
    success: true,
    message: 'Spot reviews fetched',
    data: items,
    meta: { pagination, ratingSummary },
  });
});

const getDemandHeatmap = asyncHandler(async (req, res) => {
  const heatmap = await spotService.getDemandHeatmap(req.query);
  return sendSuccess(res, heatmap, 'Demand heatmap generated');
});

module.exports = {
  createSpot,
  searchSpots,
  getMySpots,
  getSpotById,
  updateSpot,
  setAvailability,
  addBlackout,
  getSuggestedPrice,
  getHostDashboard,
  getHostAnalytics,
  getSpotCalendar,
  getSpotReviews,
  getDemandHeatmap,
};
