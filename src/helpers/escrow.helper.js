const { prisma } = require('../config/database');
const { BOOKING_STATUS, PAYMENT_STATUS } = require('../constants');
const { roundMoney } = require('../utils/json');
const { emitToUser } = require('../utils/realtime');
const { sendNotification } = require('./notification.helper');
const { recomputeTrustLevel } = require('./trust.helper');
const { rewardReferralIfEligible } = require('./referral.helper');
const { getPointsConfig, adjustPoints } = require('./points.helper');

/**
 * Releases held escrow funds for a booking to the host wallet (minus platform commission),
 * rewards seeker referral if eligible, updates trust level, and emits live Socket.IO status.
 */
const releaseBookingEscrow = async (bookingId, { tx = null, confirmedBy = 'HOST' } = {}) => {
  const execute = async (client) => {
    const booking = await client.booking.findUnique({
      where: { id: bookingId },
      include: { spot: { select: { id: true, hostId: true, title: true } } },
    });

    if (!booking) return null;
    if (booking.status === BOOKING_STATUS.COMPLETED) return booking;

    const hostEarnings = roundMoney(
      booking.hostPayout + (booking.overstayAmount || 0) + (booking.evChargeAmount || 0)
    );

    await client.payment.updateMany({
      where: {
        bookingId: booking.id,
        status: { in: [PAYMENT_STATUS.HELD, PAYMENT_STATUS.CAPTURED] },
      },
      data: { status: PAYMENT_STATUS.RELEASED },
    });

    await client.wallet.upsert({
      where: { userId: booking.spot.hostId },
      update: { balance: { increment: hostEarnings } },
      create: { userId: booking.spot.hostId, balance: hostEarnings, hold: 0, currency: 'INR' },
    });

    const completed = await client.booking.update({
      where: { id: booking.id },
      data: {
        status: BOOKING_STATUS.COMPLETED,
        hostConfirmedAt: new Date(),
      },
    });

    await recomputeTrustLevel(booking.seekerId, client);
    await rewardReferralIfEligible(booking.seekerId, 'FIRST_BOOKING', client);

    // Auto-earn ParkCoins loyalty points for the seeker on completed stay
    const ptsCfg = await getPointsConfig();
    const earnedPoints = Math.round(
      ((booking.baseAmount * ptsCfg.earnPercent) / 100) * ptsCfg.pointsPerRupee
    );
    if (earnedPoints > 0) {
      await adjustPoints({
        userId: booking.seekerId,
        points: earnedPoints,
        type: 'EARNED_BOOKING',
        description: `Earned ${earnedPoints} ParkCoins for booking ${booking.bookingCode}`,
        bookingId: booking.id,
        tx: client,
      });
    }

    await sendNotification({
      userId: booking.spot.hostId,
      type: 'PAYOUT_RELEASED',
      title: 'Earnings credited to wallet',
      body: `₹${hostEarnings} for booking ${booking.bookingCode} has been released to your wallet (${confirmedBy}).`,
      payload: { bookingId: booking.id, amount: hostEarnings },
      tx: client,
    });

    await sendNotification({
      userId: booking.seekerId,
      type: 'BOOKING_COMPLETED',
      title: 'Booking completed',
      body: `Your parking session ${booking.bookingCode} is complete. Please rate your experience!`,
      payload: { bookingId: booking.id },
      tx: client,
    });

    emitToUser(booking.seekerId, 'booking:status_updated', { bookingId: booking.id, status: BOOKING_STATUS.COMPLETED });
    emitToUser(booking.spot.hostId, 'booking:status_updated', { bookingId: booking.id, status: BOOKING_STATUS.COMPLETED });

    return completed;
  };

  if (tx) return execute(tx);
  return prisma.$transaction((client) => execute(client));
};

module.exports = { releaseBookingEscrow };
