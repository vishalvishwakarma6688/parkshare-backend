const { prisma } = require('../config/database');
const { haversineDistanceKm, getBoundingBox } = require('../utils/geo');
const { logger } = require('../utils/logger');
const { sendNotification } = require('./notification.helper');

/**
 * Finds waitlisted seekers near a newly available spot and sends live alerts.
 */
const notifyMatchingWaitlistForSpot = async (spot) => {
  try {
    const searchBox = getBoundingBox(spot.lat, spot.lng, 10);
    const candidates = await prisma.waitlistEntry.findMany({
      where: {
        isActive: true,
        lat: { gte: searchBox.minLat, lte: searchBox.maxLat },
        lng: { gte: searchBox.minLng, lte: searchBox.maxLng },
        userId: { not: spot.hostId },
      },
      include: { user: { select: { id: true } } },
    });

    const matches = candidates.filter((entry) => {
      const dist = haversineDistanceKm(entry.lat, entry.lng, spot.lat, spot.lng);
      if (dist > entry.radiusKm) return false;
      if (entry.vehicleSize && entry.vehicleSize !== spot.vehicleSize) return false;
      if (entry.hasEv === true && !spot.hasEv) return false;
      if (entry.maxHourlyPrice && spot.pricing?.hourly && spot.pricing.hourly > entry.maxHourlyPrice) {
        return false;
      }
      return true;
    });

    const now = new Date();
    for (const entry of matches) {
      await sendNotification({
        userId: entry.userId,
        type: 'WAITLIST_SPOT_AVAILABLE',
        title: 'Parking spot available nearby!',
        body: `"${spot.title}" in ${spot.city} is now open near "${entry.label || 'your saved area'}".`,
        payload: { spotId: spot.id, waitlistEntryId: entry.id },
      });

      await prisma.waitlistEntry.update({
        where: { id: entry.id },
        data: { lastNotifiedAt: now },
      });
    }

    if (matches.length > 0) {
      logger.info(`Waitlist notified ${matches.length} seeker(s) for spot ${spot.id}`);
    }
    return matches.length;
  } catch (err) {
    logger.error('Waitlist matching failed', { spotId: spot.id, error: err.message });
    return 0;
  }
};

module.exports = { notifyMatchingWaitlistForSpot };
