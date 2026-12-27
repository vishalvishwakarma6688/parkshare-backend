const { prisma, env } = require('../config');
const { BOOKING_STATUS, PAYMENT_STATUS, PASS_STATUS, BOOKING_TYPE } = require('../constants');
const {
  releaseBookingEscrow,
  sendNotification,
  calculateBookingPrice,
  getRuntimePricingConfig,
} = require('../helpers');
const { addMinutes, addDays, generateShortCode, generateNumericOtp, logger } = require('../utils');

let timerHandle = null;
let isRunning = false;

/**
 * Auto-cancels Request-to-Book requests unanswered after HOST_REQUEST_TIMEOUT_MINUTES (default 30)
 * and marks any held payments refunded (PRD Section 4.4).
 */
const expirePendingBookingRequests = async () => {
  const expired = await prisma.booking.findMany({
    where: {
      status: BOOKING_STATUS.PENDING_HOST_APPROVAL,
      expiresAt: { lte: new Date() },
    },
    select: { id: true, bookingCode: true, seekerId: true, totalAmount: true },
  });

  for (const booking of expired) {
    await prisma.$transaction(async (tx) => {
      await tx.booking.update({
        where: { id: booking.id },
        data: {
          status: BOOKING_STATUS.EXPIRED,
          cancelledBy: 'SYSTEM',
          cancelReason: 'Host did not respond within timeout',
          cancelledAt: new Date(),
        },
      });

      await tx.payment.updateMany({
        where: { bookingId: booking.id, status: { in: [PAYMENT_STATUS.HELD, PAYMENT_STATUS.CAPTURED] } },
        data: { status: PAYMENT_STATUS.REFUNDED, refundAmount: booking.totalAmount },
      });

      await sendNotification({
        userId: booking.seekerId,
        type: 'BOOKING_EXPIRED',
        title: 'Booking request expired',
        body: `Host did not reply to ${booking.bookingCode} in time. Any payment has been refunded in full.`,
        payload: { bookingId: booking.id },
        tx,
      });
    });

    logger.info(`Booking job: expired unanswered request ${booking.bookingCode}`);
  }

  return expired.length;
};

/**
 * Auto-confirms check-outs after CHECKOUT_AUTO_CONFIRM_MINUTES (default 30)
 * and releases escrow funds to the host wallet (PRD Section 4.4).
 */
const autoConfirmCheckOuts = async () => {
  const threshold = addMinutes(new Date(), -env.CHECKOUT_AUTO_CONFIRM_MINUTES);

  const pendingConfirm = await prisma.booking.findMany({
    where: {
      status: BOOKING_STATUS.CHECKED_OUT,
      checkOutAt: { lte: threshold },
    },
    select: { id: true, bookingCode: true },
  });

  for (const booking of pendingConfirm) {
    await releaseBookingEscrow(booking.id, { confirmedBy: 'AUTO_CONFIRM' });
    logger.info(`Booking job: auto-confirmed check-out & released escrow for ${booking.bookingCode}`);
  }

  return pendingConfirm.length;
};

/**
 * Sends 1-hour pre-start reminder to seekers (PRD Section 11).
 */
const sendUpcomingStartReminders = async () => {
  const now = new Date();
  const inOneHour = addMinutes(now, 60);

  const upcoming = await prisma.booking.findMany({
    where: {
      status: BOOKING_STATUS.CONFIRMED,
      reminder1hSentAt: null,
      startTime: { gt: now, lte: inOneHour },
    },
    include: { spot: { select: { title: true } } },
  });

  for (const booking of upcoming) {
    await prisma.booking.update({ where: { id: booking.id }, data: { reminder1hSentAt: now } });
    await sendNotification({
      userId: booking.seekerId,
      type: 'REMINDER_1H_START',
      title: 'Parking starts in under 1 hour',
      body: `Booking ${booking.bookingCode} at "${booking.spot.title}" begins soon. Tap Navigate when ready.`,
      payload: { bookingId: booking.id },
    });
  }

  return upcoming.length;
};

/**
 * Sends 15-min pre-end reminder with extend prompt to checked-in seekers (PRD Section 11).
 */
const sendEndingSoonReminders = async () => {
  const now = new Date();
  const in15Min = addMinutes(now, 15);

  const endingSoon = await prisma.booking.findMany({
    where: {
      status: BOOKING_STATUS.CHECKED_IN,
      reminder15mSentAt: null,
      endTime: { gt: now, lte: in15Min },
    },
    select: { id: true, bookingCode: true, seekerId: true },
  });

  for (const booking of endingSoon) {
    await prisma.booking.update({ where: { id: booking.id }, data: { reminder15mSentAt: now } });
    await sendNotification({
      userId: booking.seekerId,
      type: 'REMINDER_15M_END',
      title: 'Booking ends in 15 minutes',
      body: `Your parking session ${booking.bookingCode} ends soon. Extend in-app to avoid 1.5x overstay charges.`,
      payload: { bookingId: booking.id },
    });
  }

  return endingSoon.length;
};

/**
 * Detects active overstays (CHECKED_IN past endTime) and alerts both seeker & host (PRD Section 3.2 & 11).
 */
const detectActiveOverstays = async () => {
  const now = new Date();
  const runtimeConfig = await getRuntimePricingConfig();

  const overstays = await prisma.booking.findMany({
    where: {
      status: BOOKING_STATUS.CHECKED_IN,
      overstayAlertSentAt: null,
      endTime: { lt: now },
    },
    include: { spot: { select: { hostId: true } } },
  });

  for (const booking of overstays) {
    await prisma.booking.update({ where: { id: booking.id }, data: { overstayAlertSentAt: now } });
    await sendNotification({
      userId: booking.seekerId,
      type: 'OVERSTAY_ALERT',
      title: 'Overstay alert — additional charges apply',
      body: `Booking ${booking.bookingCode} is past end time. Overstay is billed at ${runtimeConfig.overstayMultiplier}x hourly rate.`,
      payload: { bookingId: booking.id },
    });
    await sendNotification({
      userId: booking.spot.hostId,
      type: 'OVERSTAY_ALERT',
      title: 'Driver overstay detected',
      body: `Booking ${booking.bookingCode} has exceeded its scheduled end time.`,
      payload: { bookingId: booking.id },
    });
    logger.warn(`Overstay alert triggered for booking ${booking.bookingCode}`);
  }

  return overstays.length;
};

/**
 * Auto-renews due ACTIVE monthly passes with autoRenew enabled (PRD Section 3.2).
 */
const renewDueMonthlyPasses = async () => {
  const now = new Date();
  const runtimeConfig = await getRuntimePricingConfig();

  const duePasses = await prisma.monthlyPass.findMany({
    where: {
      status: PASS_STATUS.ACTIVE,
      autoRenew: true,
      nextRenewalAt: { lte: now },
    },
    include: { spot: { include: { pricing: true } } },
  });

  for (const pass of duePasses) {
    if (!pass.spot.pricing?.monthly) continue;
    const nextStart = pass.currentEnd;
    const nextEnd = addDays(nextStart, 30);
    const price = calculateBookingPrice({
      pricing: pass.spot.pricing,
      bookingType: BOOKING_TYPE.MONTHLY,
      startTime: nextStart,
      endTime: nextEnd,
      runtimeConfig,
    });

    await prisma.$transaction(async (tx) => {
      await tx.monthlyPass.update({
        where: { id: pass.id },
        data: { currentStart: nextStart, currentEnd: nextEnd, nextRenewalAt: nextEnd, monthlyAmount: price.totalAmount },
      });
      await tx.booking.create({
        data: {
          bookingCode: generateShortCode('PKB', 8),
          spotId: pass.spotId,
          seekerId: pass.seekerId,
          vehicleId: pass.vehicleId,
          bookingType: BOOKING_TYPE.MONTHLY,
          startTime: nextStart,
          endTime: nextEnd,
          status: BOOKING_STATUS.CONFIRMED,
          baseAmount: price.baseAmount,
          serviceFee: price.serviceFee,
          gstAmount: price.gstAmount,
          depositAmount: 0,
          totalAmount: price.totalAmount - price.depositAmount,
          commission: price.commission,
          hostPayout: price.hostPayout,
          checkInOtp: generateNumericOtp(4),
        },
      });
      await sendNotification({
        userId: pass.seekerId,
        type: 'MONTHLY_PASS_RENEWED',
        title: 'Monthly pass auto-renewed',
        body: `Pass ${pass.passCode} has been renewed until ${nextEnd.toISOString().slice(0, 10)}.`,
        payload: { passId: pass.id },
        tx,
      });
    });

    logger.info(`Booking job: auto-renewed monthly pass ${pass.passCode}`);
  }

  return duePasses.length;
};

const runLifecycleTick = async () => {
  if (isRunning) return;
  isRunning = true;
  try {
    await expirePendingBookingRequests();
    await autoConfirmCheckOuts();
    await sendUpcomingStartReminders();
    await sendEndingSoonReminders();
    await detectActiveOverstays();
    await renewDueMonthlyPasses();
  } catch (err) {
    logger.error('Booking lifecycle job error', { error: err.message, stack: err.stack });
  } finally {
    isRunning = false;
  }
};

const startBookingJobs = () => {
  if (timerHandle) return;
  const intervalMs = env.BOOKING_JOB_INTERVAL_SECONDS * 1000;
  timerHandle = setInterval(runLifecycleTick, intervalMs);
  if (typeof timerHandle.unref === 'function') {
    timerHandle.unref();
  }
  logger.info(`Booking lifecycle jobs started (interval=${env.BOOKING_JOB_INTERVAL_SECONDS}s)`);
};

const stopBookingJobs = () => {
  if (!timerHandle) return;
  clearInterval(timerHandle);
  timerHandle = null;
  logger.info('Booking lifecycle jobs stopped');
};

module.exports = {
  startBookingJobs,
  stopBookingJobs,
  expirePendingBookingRequests,
  autoConfirmCheckOuts,
  sendUpcomingStartReminders,
  sendEndingSoonReminders,
  detectActiveOverstays,
  renewDueMonthlyPasses,
};
