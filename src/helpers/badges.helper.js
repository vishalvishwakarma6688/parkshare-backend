const { prisma } = require('../config/database');
const { HOST_BADGES, SPOT_STATUS, BOOKING_STATUS, TRUST_LEVELS } = require('../constants');

const computeHostBadges = async (hostId) => {
  const [user, spots, completedBookings] = await Promise.all([
    prisma.user.findUnique({ where: { id: hostId }, select: { trustLevel: true } }),
    prisma.spot.findMany({
      where: { hostId, status: SPOT_STATUS.ACTIVE },
      select: { hasEv: true, instantBook: true, ratingAvg: true, ratingCount: true },
    }),
    prisma.booking.count({
      where: { spot: { hostId }, status: BOOKING_STATUS.COMPLETED },
    }),
  ]);

  if (!user) return [];

  const badges = [];

  if (user.trustLevel === TRUST_LEVELS.HOST_VERIFIED) {
    badges.push({ code: HOST_BADGES.VERIFIED_HOST, label: 'Verified Host' });
  }
  if (spots.some((s) => s.hasEv)) {
    badges.push({ code: HOST_BADGES.EV_FRIENDLY, label: 'EV Charger Ready' });
  }
  if (spots.some((s) => s.instantBook)) {
    badges.push({ code: HOST_BADGES.INSTANT_BOOK_PRO, label: 'Instant Book Host' });
  }

  const ratedSpots = spots.filter((s) => s.ratingCount > 0);
  const overallAvg =
    ratedSpots.length > 0
      ? ratedSpots.reduce((sum, s) => sum + s.ratingAvg, 0) / ratedSpots.length
      : 0;

  if (overallAvg >= 4.5 && ratedSpots.reduce((sum, s) => sum + s.ratingCount, 0) >= 3) {
    badges.push({ code: HOST_BADGES.TOP_RATED, label: 'Top Rated' });
  }
  if (completedBookings >= 10 && overallAvg >= 4.5) {
    badges.push({ code: HOST_BADGES.SUPER_HOST, label: 'Super Host' });
  }

  return badges;
};

module.exports = { computeHostBadges };
