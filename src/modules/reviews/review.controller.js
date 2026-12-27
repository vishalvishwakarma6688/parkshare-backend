const reviewService = require('./review.service');
const { asyncHandler, sendCreated, sendSuccess } = require('../../utils');

const createReview = asyncHandler(async (req, res) => {
  const review = await reviewService.createReview({
    bookingId: req.params.id,
    reviewerId: req.user.id,
    rating: req.body.rating,
    comment: req.body.comment,
  });
  return sendCreated(res, review, 'Review submitted successfully');
});

const flagReview = asyncHandler(async (req, res) => {
  const review = await reviewService.flagReview(req.params.id, req.user.id, req.body?.reason);
  return sendSuccess(res, review, 'Review flagged for moderation');
});

module.exports = { createReview, flagReview };
