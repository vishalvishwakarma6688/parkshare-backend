const { prisma } = require('../../config');
const { BOOKING_STATUS } = require('../../constants');
const { sendNotification, notifyAdmins, getPointsConfig, adjustPoints } = require('../../helpers');
const { notFound, forbidden, badRequest, conflict } = require('../../utils');

const createReview = async ({ bookingId, reviewerId, rating, comment = null }) => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { spot: true },
  });

  if (!booking) throw notFound('Booking not found');

  const isSeeker = booking.seekerId === reviewerId;
  const isHost = booking.spot.hostId === reviewerId;
  if (!isSeeker && !isHost) throw forbidden('Only booking participants can leave a review');

  if (![BOOKING_STATUS.CHECKED_OUT, BOOKING_STATUS.COMPLETED].includes(booking.status)) {
    throw badRequest('Reviews can only be submitted after check-out');
  }

  const existing = await prisma.review.findUnique({
    where: { bookingId_reviewerId: { bookingId, reviewerId } },
  });
  if (existing) throw conflict('You have already reviewed this booking');

  const revieweeId = isSeeker ? booking.spot.hostId : booking.seekerId;

  return prisma.$transaction(async (tx) => {
    const review = await tx.review.create({
      data: { bookingId, reviewerId, revieweeId, rating, comment },
    });

    // When seeker rates host, recompute the spot's average rating
    if (isSeeker) {
      const agg = await tx.review.aggregate({
        where: { booking: { spotId: booking.spotId }, revieweeId: booking.spot.hostId },
        _avg: { rating: true },
        _count: { rating: true },
      });

      await tx.spot.update({
        where: { id: booking.spotId },
        data: {
          ratingAvg: Number((agg._avg.rating || 0).toFixed(2)),
          ratingCount: agg._count.rating,
        },
      });
    }

    // Credit bonus ParkCoins for leaving a review
    const ptsCfg = await getPointsConfig();
    if (ptsCfg.reviewBonus > 0) {
      await adjustPoints({
        userId: reviewerId,
        points: ptsCfg.reviewBonus,
        type: 'EARNED_REVIEW',
        description: `Bonus ParkCoins for reviewing booking ${booking.bookingCode}`,
        bookingId,
        tx,
      });
    }

    return review;
  });
};

const flagReview = async (reviewId, reporterId, reason = 'Abusive or inappropriate content') => {
  const review = await prisma.review.findUnique({ where: { id: reviewId } });
  if (!review) throw notFound('Review not found');

  const updated = await prisma.review.update({
    where: { id: reviewId },
    data: { isFlagged: true },
  });

  await notifyAdmins({
    type: 'REVIEW_FLAGGED',
    title: 'Review flagged for moderation',
    body: `Review ${reviewId} flagged by user ${reporterId}: ${reason}`,
    payload: { reviewId, reporterId },
  });

  return updated;
};

module.exports = { createReview, flagReview };
