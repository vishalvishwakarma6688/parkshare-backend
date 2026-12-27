const { prisma } = require('../config/database');
const { TRUST_LEVELS, KYC_TYPE, KYC_STATUS, BOOKING_STATUS, SPOT_STATUS } = require('../constants');

/**
 * Recomputes user trust level per PRD Section 5.2:
 * - BASIC: OTP only
 * - VERIFIED: OTP + approved Driving Licence + at least one vehicle
 * - TRUSTED: VERIFIED + 5 completed bookings
 * - HOST_VERIFIED: KYC approved + active approved spot
 */
const recomputeTrustLevel = async (userId, tx = null) => {
  const client = tx || prisma;

  const [approvedSpotCount, approvedKyc, vehicleCount, completedBookings] = await Promise.all([
    client.spot.count({ where: { hostId: userId, status: SPOT_STATUS.ACTIVE } }),
    client.kycRecord.findMany({
      where: { userId, status: KYC_STATUS.APPROVED },
      select: { type: true },
    }),
    client.vehicle.count({ where: { userId } }),
    client.booking.count({ where: { seekerId: userId, status: BOOKING_STATUS.COMPLETED } }),
  ]);

  const approvedTypes = new Set(approvedKyc.map((item) => item.type));
  const hasHostId = approvedTypes.has(KYC_TYPE.AADHAAR) || approvedTypes.has(KYC_TYPE.PAN);
  const hasDl = approvedTypes.has(KYC_TYPE.DRIVING_LICENCE);

  let nextLevel = TRUST_LEVELS.BASIC;

  if (hasDl && vehicleCount > 0) {
    nextLevel = TRUST_LEVELS.VERIFIED;
  }
  if (nextLevel === TRUST_LEVELS.VERIFIED && completedBookings >= 5) {
    nextLevel = TRUST_LEVELS.TRUSTED;
  }
  if (approvedSpotCount > 0 && hasHostId) {
    nextLevel = TRUST_LEVELS.HOST_VERIFIED;
  }

  await client.user.update({
    where: { id: userId },
    data: { trustLevel: nextLevel },
  });

  return nextLevel;
};

module.exports = { recomputeTrustLevel };
