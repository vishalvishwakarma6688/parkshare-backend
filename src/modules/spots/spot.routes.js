const express = require('express');
const { authenticate, optionalAuthenticate, validate } = require('../../middlewares');
const {
  createSpotSchema,
  updateSpotSchema,
  spotIdParamSchema,
  searchSpotsSchema,
  availabilitySchema,
  blackoutSchema,
  suggestedPriceSchema,
  calendarQuerySchema,
  heatmapQuerySchema,
} = require('./spot.validator');
const spotController = require('./spot.controller');

const router = express.Router();

// Static routes must precede /:id
router.get('/search', optionalAuthenticate, validate(searchSpotsSchema), spotController.searchSpots);
router.get('/suggested-price', optionalAuthenticate, validate(suggestedPriceSchema), spotController.getSuggestedPrice);
router.get('/heatmap', optionalAuthenticate, validate(heatmapQuerySchema), spotController.getDemandHeatmap);
router.get('/host/mine', authenticate, spotController.getMySpots);
router.get('/host/dashboard', authenticate, spotController.getHostDashboard);
router.get('/host/analytics', authenticate, spotController.getHostAnalytics);
router.get('/:id', optionalAuthenticate, validate(spotIdParamSchema), spotController.getSpotById);
router.get('/:id/reviews', validate(spotIdParamSchema), spotController.getSpotReviews);

// Protected host routes
router.post('/', authenticate, validate(createSpotSchema), spotController.createSpot);
router.put('/:id', authenticate, validate(updateSpotSchema), spotController.updateSpot);
router.get('/:id/calendar', authenticate, validate(calendarQuerySchema), spotController.getSpotCalendar);
router.put('/:id/availability', authenticate, validate(availabilitySchema), spotController.setAvailability);
router.post('/:id/blackouts', authenticate, validate(blackoutSchema), spotController.addBlackout);

module.exports = router;
