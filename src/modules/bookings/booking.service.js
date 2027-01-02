const { prisma, env } = require('../../config');
const { SPOT_STATUS, BOOKING_STATUS, ACTIVE_BOOKING_STATUSES, PAYMENT_STATUS } = require('../../constants');
const {
  calculateBookingPrice,
  calculateOverstayCharge,
  calculateRefund,
  getRuntimePricingConfig,
  parsePagination,
  buildPaginationMeta,
  formatSpot,
  sanitizeUser,
  isWithinWeeklyAvailability,
  releaseBookingEscrow,
  getPointsConfig,
  calculatePointsRedemption,
  adjustPoints,
  sendNotification,
  notifyAdmins,
  notifyMatchingWaitlistForSpot,
  logAudit,
} = require('../../helpers');
const {
  generateNumericOtp,
  generateShortCode,
  sha256,
  addMinutes,
  diffInMinutes,
  roundMoney,
  emitToUser,
  badRequest,
  notFound,
  forbidden,
  conflict,
} = require('../../utils');
const { validateAndComputeCoupon } = require('../coupons/coupon.service');

const formatBooking = (booking) => {
  if (!booking) return null;
  return {
    ...booking,
    ...(booking.spot && { spot: formatSpot(booking.spot) }),
    ...(booking.seeker && { seeker: sanitizeUser(booking.seeker) }),
  };
};

/**
 * Returns exact price breakup before seeker commits to booking (PRD Section 4.3 Step 6).
 */
const quoteBooking = async (
  { spotId, bookingType, startTime, endTime, couponCode = null, usePoints = false },
  userId = null
) => {
  const spot = await prisma.spot.findUnique({
    where: { id: spotId },
    include: { pricing: true, availability: true },
  });

  if (!spot || spot.status !== SPOT_STATUS.ACTIVE) {
    throw notFound('Active parking spot not found');
  }

  const start = new Date(startTime);
  const end = new Date(endTime);
  if (end <= start) throw badRequest('End time must be after start time');

  const [availableBySchedule, runtimeConfig] = [
    isWithinWeeklyAvailability(spot.availability, start, end),
    await getRuntimePricingConfig(),
  ];
  const breakdown = calculateBookingPrice({
    pricing: spot.pricing,
    bookingType,
    startTime: start,
    endTime: end,
    runtimeConfig,
  });

  let appliedCoupon = null;
  let discountAmount = 0;
  if (couponCode) {
    const validated = await validateAndComputeCoupon({
      code: couponCode,
      userId,
      baseAmount: breakdown.baseAmount,
      bookingType,
    });
    discountAmount = validated.discountAmount;
    appliedCoupon = {
      code: validated.coupon.code,
      title: validated.coupon.title,
      discountAmount,
    };
  }

  let pointsUsed = 0;
  let pointsDiscount = 0;
  if (usePoints && userId) {
    const [u, ptsCfg] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { pointsBalance: true } }),
      getPointsConfig(),
    ]);
    const remainingBase = Math.max(0, breakdown.baseAmount - discountAmount);
    const redemption = calculatePointsRedemption({
      userBalance: u?.pointsBalance ?? 0,
      baseAmount: remainingBase,
      config: ptsCfg,
    });
    pointsUsed = redemption.pointsUsed;
    pointsDiscount = redemption.pointsDiscount;
  }

  return {
    spotId: spot.id,
    bookingType,
    instantBook: spot.instantBook,
    availableBySchedule,
    appliedCoupon,
    pointsUsed,
    pointsDiscount,
    breakdown: {
      ...breakdown,
      discountAmount,
      pointsUsed,
      pointsDiscount,
      totalAmount: roundMoney(Math.max(0, breakdown.totalAmount - discountAmount - pointsDiscount)),
    },
  };
};

/**
 * Creates a booking inside a serialized Prisma transaction to prevent double booking.
 */
const createBooking = async (seekerId, payload, ipAddress = null) => {
  const startTime = new Date(payload.startTime);
  const endTime = new Date(payload.endTime);

  if (startTime < new Date()) {
    throw badRequest('Start time must be in the future');
  }
  if (endTime <= startTime) {
    throw badRequest('End time must be after start time');
  }

  const booking = await prisma.$transaction(async (tx) => {
    const spot = await tx.spot.findUnique({
      where: { id: payload.spotId },
      include: { pricing: true, availability: true },
    });

    if (!spot || spot.status !== SPOT_STATUS.ACTIVE) {
      throw notFound('Active parking spot not found');
    }
    if (spot.hostId === seekerId) {
      throw badRequest('You cannot book your own parking spot');
    }

    // Enforce host blacklist / seeker block (PRD Section 13)
    const block = await tx.userBlock.findFirst({
      where: {
        OR: [
          { blockerId: spot.hostId, blockedId: seekerId },
          { blockerId: seekerId, blockedId: spot.hostId },
        ],
      },
    });
    if (block) {
      throw forbidden('Booking cannot be completed due to a user block restriction', 'USER_BLOCKED');
    }

    const vehicle = await tx.vehicle.findUnique({ where: { id: payload.vehicleId } });
    if (!vehicle || vehicle.userId !== seekerId) {
      throw badRequest('Selected vehicle does not belong to your account');
    }

    // Enforce weekly availability schedule
    if (!isWithinWeeklyAvailability(spot.availability, startTime, endTime)) {
      throw conflict('Requested time window is outside the host weekly availability schedule', 'OUTSIDE_AVAILABILITY');
    }

    // Check blackout conflict
    const blackoutConflict = await tx.spotBlackout.findFirst({
      where: {
        spotId: spot.id,
        startDatetime: { lt: endTime },
        endDatetime: { gt: startTime },
      },
    });
    if (blackoutConflict) {
      throw conflict('This spot is unavailable during the requested window (blackout period)');
    }

    // Check double-booking conflict
    const overlapping = await tx.booking.findFirst({
      where: {
        spotId: spot.id,
        status: { in: ACTIVE_BOOKING_STATUSES },
        startTime: { lt: endTime },
        endTime: { gt: startTime },
      },
    });
    if (overlapping) {
      throw conflict('This parking spot is already booked for the selected time range', 'SPOT_ALREADY_BOOKED');
    }

    const runtimeConfig = await getRuntimePricingConfig();
    const price = calculateBookingPrice({
      pricing: spot.pricing,
      bookingType: payload.bookingType,
      startTime,
      endTime,
      runtimeConfig,
    });

    // Apply optional promo coupon (reduces seeker totalAmount; hostPayout stays untouched)
    let appliedCoupon = null;
    let discountAmount = 0;
    if (payload.couponCode) {
      const validated = await validateAndComputeCoupon({
        code: payload.couponCode,
        userId: seekerId,
        baseAmount: price.baseAmount,
        bookingType: payload.bookingType,
        tx,
      });
      appliedCoupon = validated.coupon;
      discountAmount = validated.discountAmount;
    }

    // Apply optional ParkCoins redemption (hostPayout stays untouched)
    let pointsUsed = 0;
    let pointsDiscount = 0;
    if (payload.usePoints) {
      const [seekerRec, ptsCfg] = await Promise.all([
        tx.user.findUnique({ where: { id: seekerId }, select: { pointsBalance: true } }),
        getPointsConfig(),
      ]);
      const remainingBase = Math.max(0, price.baseAmount - discountAmount);
      const redemption = calculatePointsRedemption({
        userBalance: seekerRec?.pointsBalance ?? 0,
        baseAmount: remainingBase,
        config: ptsCfg,
      });
      pointsUsed = redemption.pointsUsed;
      pointsDiscount = redemption.pointsDiscount;
    }

    const finalTotalAmount = roundMoney(
      Math.max(0, price.totalAmount - discountAmount - pointsDiscount)
    );

    let initialStatus;
    if (runtimeConfig.requirePaymentBeforeConfirm) {
      initialStatus = BOOKING_STATUS.PENDING_PAYMENT;
    } else {
      initialStatus = spot.instantBook
        ? BOOKING_STATUS.CONFIRMED
        : BOOKING_STATUS.PENDING_HOST_APPROVAL;
    }

    const created = await tx.booking.create({
      data: {
        bookingCode: generateShortCode('PKB', 8),
        spotId: spot.id,
        seekerId,
        vehicleId: vehicle.id,
        bookingType: payload.bookingType,
        startTime,
        endTime,
        status: initialStatus,
        baseAmount: price.baseAmount,
        serviceFee: price.serviceFee,
        gstAmount: price.gstAmount,
        depositAmount: price.depositAmount,
        couponCode: appliedCoupon ? appliedCoupon.code : null,
        discountAmount,
        pointsUsed,
        pointsDiscount,
        totalAmount: finalTotalAmount,
        commission: price.commission,
        hostPayout: price.hostPayout,
        checkInOtp: generateNumericOtp(4),
        expiresAt: spot.instantBook ? null : addMinutes(new Date(), env.HOST_REQUEST_TIMEOUT_MINUTES),
      },
      include: { spot: { include: { pricing: true } }, vehicle: true },
    });

    if (appliedCoupon) {
      await tx.coupon.update({
        where: { id: appliedCoupon.id },
        data: { usedCount: { increment: 1 } },
      });
      await tx.couponRedemption.create({
        data: {
          couponId: appliedCoupon.id,
          userId: seekerId,
          bookingId: created.id,
          discountAmount,
        },
      });
    }

    if (pointsUsed > 0) {
      await adjustPoints({
        userId: seekerId,
        points: -pointsUsed,
        type: 'REDEEMED_BOOKING',
        description: `Redeemed ${pointsUsed} ParkCoins on booking ${created.bookingCode}`,
        bookingId: created.id,
        tx,
      });
    }

    // Notify host (request) or both (instant confirmed)
    await sendNotification({
      userId: spot.hostId,
      type: spot.instantBook ? 'BOOKING_CONFIRMED' : 'BOOKING_REQUEST',
      title: spot.instantBook ? 'New instant booking confirmed' : 'New booking request',
      body: spot.instantBook
        ? `Booking ${created.bookingCode} is confirmed for "${spot.title}".`
        : `Booking request ${created.bookingCode} awaiting approval (${env.HOST_REQUEST_TIMEOUT_MINUTES} min).`,
      payload: { bookingId: created.id, spotId: spot.id },
      tx,
    });

    if (spot.instantBook) {
      await sendNotification({
        userId: seekerId,
        type: 'BOOKING_CONFIRMED',
        title: 'Booking confirmed!',
        body: `Your parking spot "${spot.title}" is confirmed (${created.bookingCode}).`,
        payload: { bookingId: created.id },
        tx,
      });
    }

    return created;
  });

  await logAudit({
    actorId: seekerId,
    action: 'BOOKING_CREATED',
    entity: 'Booking',
    entityId: booking.id,
    metadata: { spotId: booking.spotId, status: booking.status, totalAmount: booking.totalAmount },
    ipAddress,
  });

  emitToUser(booking.spot.hostId, 'booking:status_updated', { bookingId: booking.id, status: booking.status });
  emitToUser(seekerId, 'booking:status_updated', { bookingId: booking.id, status: booking.status });

  return formatBooking(booking);
};

const listBookings = async (userId, query) => {
  const { page, limit, skip } = parsePagination(query);
  const roleFilter = query.as === 'host'
    ? { spot: { hostId: userId } }
    : { seekerId: userId };

  const where = {
    ...roleFilter,
    ...(query.status && { status: query.status }),
  };

  const [bookings, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      include: { spot: { include: { pricing: true } }, vehicle: true, seeker: true },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.booking.count({ where }),
  ]);

  return {
    items: bookings.map(formatBooking),
    pagination: buildPaginationMeta({ total, page, limit }),
  };
};

const getBookingById = async (bookingId, userId) => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      spot: { include: { pricing: true, host: true } },
      vehicle: true,
      seeker: true,
      extensions: { orderBy: { createdAt: 'desc' } },
      payments: { orderBy: { createdAt: 'desc' } },
      reviews: true,
    },
  });

  if (!booking) throw notFound('Booking not found');
  if (booking.seekerId !== userId && booking.spot.hostId !== userId) {
    throw forbidden('You are not authorized to view this booking');
  }

  return formatBooking(booking);
};

const respondToBookingRequest = async (bookingId, hostId, accept) => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { spot: true },
  });

  if (!booking) throw notFound('Booking not found');
  if (booking.spot.hostId !== hostId) throw forbidden('Only the spot host can respond to this booking');
  if (booking.status !== BOOKING_STATUS.PENDING_HOST_APPROVAL) {
    throw badRequest(`Cannot respond to booking in status ${booking.status}`);
  }

  const nextStatus = accept ? BOOKING_STATUS.CONFIRMED : BOOKING_STATUS.CANCELLED_BY_HOST;

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.booking.update({
      where: { id: bookingId },
      data: {
        status: nextStatus,
        expiresAt: null,
        ...(!accept && { cancelledBy: 'HOST', cancelledAt: new Date(), cancelReason: 'Declined by host' }),
      },
    });

    if (!accept) {
      await tx.payment.updateMany({
        where: { bookingId, status: { in: [PAYMENT_STATUS.HELD, PAYMENT_STATUS.CAPTURED] } },
        data: { status: PAYMENT_STATUS.REFUNDED, refundAmount: booking.totalAmount },
      });
    }

    await sendNotification({
      userId: booking.seekerId,
      type: accept ? 'BOOKING_CONFIRMED' : 'BOOKING_DECLINED',
      title: accept ? 'Booking accepted by host' : 'Booking declined by host',
      body: accept
        ? `Host accepted your booking ${booking.bookingCode}. You are all set!`
        : `Host declined booking ${booking.bookingCode}. Any payment will be refunded in full.`,
      payload: { bookingId },
      tx,
    });

    return res;
  });

  emitToUser(booking.seekerId, 'booking:status_updated', { bookingId, status: nextStatus });
  emitToUser(hostId, 'booking:status_updated', { bookingId, status: nextStatus });

  return formatBooking(updated);
};

const cancelBooking = async (bookingId, userId, reason = null) => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { spot: true },
  });

  if (!booking) throw notFound('Booking not found');

  const isSeeker = booking.seekerId === userId;
  const isHost = booking.spot.hostId === userId;
  if (!isSeeker && !isHost) throw forbidden('You cannot cancel this booking');

  const cancellable = [
    BOOKING_STATUS.PENDING_PAYMENT,
    BOOKING_STATUS.PENDING_HOST_APPROVAL,
    BOOKING_STATUS.CONFIRMED,
  ];
  if (!cancellable.includes(booking.status)) {
    throw badRequest(`Bookings in status ${booking.status} cannot be cancelled`);
  }

  const runtimeConfig = await getRuntimePricingConfig();
  const cancelledBy = isHost ? 'HOST' : 'SEEKER';
  const refundCalc = calculateRefund({
    cancelledBy,
    bookingStartTime: booking.startTime,
    baseAmount: booking.baseAmount,
    totalAmount: booking.totalAmount,
    depositAmount: booking.depositAmount,
    lateCancelHostSharePercent: runtimeConfig.lateCancelHostSharePercent,
  });

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.booking.update({
      where: { id: bookingId },
      data: {
        status: isHost ? BOOKING_STATUS.CANCELLED_BY_HOST : BOOKING_STATUS.CANCELLED_BY_SEEKER,
        cancelledBy,
        cancelReason: reason,
        cancelledAt: new Date(),
      },
    });

    // Apply host cancellation penalty & ranking drop score (PRD Section 4.5 & 6.4)
    if (isHost) {
      await tx.user.update({
        where: { id: booking.spot.hostId },
        data: {
          hostCancelCount: { increment: 1 },
          rankingPenaltyScore: { increment: runtimeConfig.hostCancelPenaltyPoints },
        },
      });
    }

    // Update payment record refund state
    if (refundCalc.refundAmount > 0) {
      const paymentStatus =
        refundCalc.refundPercent === 100 ? PAYMENT_STATUS.REFUNDED : PAYMENT_STATUS.PARTIALLY_REFUNDED;
      await tx.payment.updateMany({
        where: { bookingId, status: { in: [PAYMENT_STATUS.HELD, PAYMENT_STATUS.CAPTURED] } },
        data: { status: paymentStatus, refundAmount: refundCalc.refundAmount },
      });
    }

    // Credit host share on late seeker cancellations
    if (refundCalc.hostShare > 0) {
      await tx.wallet.upsert({
        where: { userId: booking.spot.hostId },
        update: { balance: { increment: refundCalc.hostShare } },
        create: { userId: booking.spot.hostId, balance: refundCalc.hostShare, hold: 0, currency: 'INR' },
      });
    }

    const otherPartyId = isHost ? booking.seekerId : booking.spot.hostId;
    await sendNotification({
      userId: otherPartyId,
      type: 'BOOKING_CANCELLED',
      title: `Booking cancelled by ${cancelledBy.toLowerCase()}`,
      body: `Booking ${booking.bookingCode} was cancelled.${reason ? ` Reason: ${reason}` : ''}`,
      payload: { bookingId, refund: refundCalc },
      tx,
    });

    return res;
  });

  await logAudit({
    actorId: userId,
    action: 'BOOKING_CANCELLED',
    entity: 'Booking',
    entityId: bookingId,
    metadata: { cancelledBy, refund: refundCalc, reason },
  });

  // Notify waitlisted seekers that this spot opened up + emit live status update
  emitToUser(booking.seekerId, 'booking:status_updated', { bookingId, status: updated.status });
  emitToUser(booking.spot.hostId, 'booking:status_updated', { bookingId, status: updated.status });
  if (booking.spot.status === SPOT_STATUS.ACTIVE) {
    notifyMatchingWaitlistForSpot(booking.spot);
  }

  return {
    booking: formatBooking(updated),
    refund: refundCalc,
  };
};

const getCheckInPass = async (bookingId, userId) => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { spot: { select: { id: true, hostId: true, title: true, societyName: true, tower: true, spotNumber: true } } },
  });
  if (!booking) throw notFound('Booking not found');
  if (booking.seekerId !== userId && booking.spot.hostId !== userId) {
    throw forbidden('Not authorized to view check-in pass');
  }

  const qrToken = sha256(`${booking.id}:${booking.bookingCode}:${booking.checkInOtp}`).slice(0, 24);
  return {
    bookingId: booking.id,
    bookingCode: booking.bookingCode,
    otp: booking.checkInOtp,
    qrPayload: JSON.stringify({
      type: 'PARKSHARE_CHECKIN',
      bookingCode: booking.bookingCode,
      token: qrToken,
    }),
    spot: booking.spot,
  };
};

const checkIn = async (bookingId, userId, { otp, photoUrl }) => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { spot: { select: { hostId: true } } },
  });
  if (!booking) throw notFound('Booking not found');
  if (booking.seekerId !== userId) throw forbidden('Only the booking seeker can check in');
  if (booking.status !== BOOKING_STATUS.CONFIRMED) {
    throw badRequest(`Cannot check in when booking status is ${booking.status}`);
  }
  if (otp && booking.checkInOtp && otp !== booking.checkInOtp) {
    throw badRequest('Invalid check-in OTP', null, 'INVALID_CHECKIN_OTP');
  }

  const updated = await prisma.booking.update({
    where: { id: bookingId },
    data: {
      status: BOOKING_STATUS.CHECKED_IN,
      checkInAt: new Date(),
      checkInPhoto: photoUrl || null,
    },
  });

  await sendNotification({
    userId: booking.spot.hostId,
    type: 'BOOKING_CHECKIN',
    title: 'Driver checked in',
    body: `Seeker checked in for booking ${booking.bookingCode}.`,
    payload: { bookingId },
  });

  emitToUser(booking.seekerId, 'booking:status_updated', { bookingId, status: BOOKING_STATUS.CHECKED_IN });
  emitToUser(booking.spot.hostId, 'booking:status_updated', { bookingId, status: BOOKING_STATUS.CHECKED_IN });

  return formatBooking(updated);
};

const checkOut = async (bookingId, userId, { photoUrl }) => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { spot: { include: { pricing: true } } },
  });

  if (!booking) throw notFound('Booking not found');
  if (booking.seekerId !== userId) throw forbidden('Only the booking seeker can check out');
  if (booking.status !== BOOKING_STATUS.CHECKED_IN) {
    throw badRequest(`Cannot check out when booking status is ${booking.status}`);
  }

  const runtimeConfig = await getRuntimePricingConfig();
  const now = new Date();
  const overstayMinutes = Math.max(0, diffInMinutes(booking.endTime, now));
  const overstayAmount = calculateOverstayCharge({
    hourlyRate: booking.spot.pricing?.hourly || 0,
    overstayMinutes,
    multiplier: runtimeConfig.overstayMultiplier,
  });

  const updated = await prisma.booking.update({
    where: { id: bookingId },
    data: {
      status: BOOKING_STATUS.CHECKED_OUT,
      checkOutAt: now,
      checkOutPhoto: photoUrl || null,
      overstayAmount,
      totalAmount: roundMoney(booking.totalAmount + overstayAmount),
    },
  });

  await sendNotification({
    userId: booking.spot.hostId,
    type: 'BOOKING_CHECKOUT',
    title: 'Driver checked out — please confirm',
    body: `Seeker checked out of ${booking.bookingCode}. Auto-confirms in ${env.CHECKOUT_AUTO_CONFIRM_MINUTES} minutes.`,
    payload: { bookingId, overstayAmount },
  });

  emitToUser(booking.seekerId, 'booking:status_updated', { bookingId, status: BOOKING_STATUS.CHECKED_OUT });
  emitToUser(booking.spot.hostId, 'booking:status_updated', { bookingId, status: BOOKING_STATUS.CHECKED_OUT });

  return {
    booking: formatBooking(updated),
    overstayMinutes: Math.round(overstayMinutes),
    overstayAmount,
  };
};

const confirmCheckOut = async (bookingId, hostId) => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { spot: { select: { hostId: true } } },
  });

  if (!booking) throw notFound('Booking not found');
  if (booking.spot.hostId !== hostId) throw forbidden('Only the host can confirm check-out');
  if (booking.status !== BOOKING_STATUS.CHECKED_OUT) {
    throw badRequest(`Cannot confirm check-out when booking status is ${booking.status}`);
  }

  const completed = await releaseBookingEscrow(bookingId, { confirmedBy: 'HOST' });
  return formatBooking(completed);
};

const extendBooking = async (bookingId, userId, newEndTimeIso) => {
  const newEndTime = new Date(newEndTimeIso);

  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { spot: { include: { pricing: true } } },
    });

    if (!booking) throw notFound('Booking not found');
    if (booking.seekerId !== userId) throw forbidden('Only the seeker can extend this booking');
    if (![BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.CHECKED_IN].includes(booking.status)) {
      throw badRequest('Only confirmed or active bookings can be extended');
    }
    if (newEndTime <= booking.endTime) {
      throw badRequest('New end time must be after the current end time');
    }

    const conflictBooking = await tx.booking.findFirst({
      where: {
        id: { not: booking.id },
        spotId: booking.spotId,
        status: { in: ACTIVE_BOOKING_STATUSES },
        startTime: { lt: newEndTime },
        endTime: { gt: booking.endTime },
      },
    });
    if (conflictBooking) {
      throw conflict('Cannot extend: another booking occupies the extended window');
    }

    const runtimeConfig = await getRuntimePricingConfig();
    const extraMinutes = diffInMinutes(booking.endTime, newEndTime);
    const hourlyRate = booking.spot.pricing?.hourly || 0;
    const extraBase = roundMoney(Math.ceil(extraMinutes / 60) * hourlyRate);
    const extraCommission = roundMoney((extraBase * runtimeConfig.commissionPercent) / 100);
    const extraGst = roundMoney((extraCommission * runtimeConfig.gstPercent) / 100);
    const extraHostPayout = roundMoney(extraBase - extraCommission);
    const extraAmount = roundMoney(extraBase + extraGst);

    const extension = await tx.bookingExtension.create({
      data: {
        bookingId: booking.id,
        previousEndTime: booking.endTime,
        newEndTime,
        extraAmount,
      },
    });

    const updatedBooking = await tx.booking.update({
      where: { id: booking.id },
      data: {
        endTime: newEndTime,
        baseAmount: roundMoney(booking.baseAmount + extraBase),
        commission: roundMoney(booking.commission + extraCommission),
        gstAmount: roundMoney(booking.gstAmount + extraGst),
        hostPayout: roundMoney(booking.hostPayout + extraHostPayout),
        totalAmount: roundMoney(booking.totalAmount + extraAmount),
      },
    });

    await sendNotification({
      userId: booking.spot.hostId,
      type: 'BOOKING_EXTENDED',
      title: 'Booking extended',
      body: `Booking ${booking.bookingCode} extended until ${newEndTime.toISOString()}.`,
      payload: { bookingId, extraAmount, extraHostPayout },
      tx,
    });

    emitToUser(booking.seekerId, 'booking:status_updated', {
      bookingId,
      status: updatedBooking.status,
      extendedUntil: newEndTime.toISOString(),
    });
    emitToUser(booking.spot.hostId, 'booking:status_updated', {
      bookingId,
      status: updatedBooking.status,
      extendedUntil: newEndTime.toISOString(),
    });

    return {
      booking: formatBooking(updatedBooking),
      extension,
      breakdown: { extraBase, extraCommission, extraGst, extraHostPayout, extraAmount },
    };
  });
};

const triggerSos = async (bookingId, userId, { note = null, lat = null, lng = null }, ipAddress = null) => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { spot: { select: { hostId: true, title: true } } },
  });
  if (!booking) throw notFound('Booking not found');
  if (booking.seekerId !== userId && booking.spot.hostId !== userId) {
    throw forbidden('Only booking participants can trigger SOS');
  }

  await logAudit({
    actorId: userId,
    action: 'SOS_TRIGGERED',
    entity: 'Booking',
    entityId: bookingId,
    metadata: { bookingCode: booking.bookingCode, note, lat, lng },
    ipAddress,
  });

  await notifyAdmins({
    type: 'SOS_ALERT',
    title: `URGENT SOS: Booking ${booking.bookingCode}`,
    body: note || 'Emergency SOS triggered by participant during active booking.',
    payload: { bookingId, userId, lat, lng },
  });

  return { alerted: true, bookingCode: booking.bookingCode };
};

/**
 * Generates structured GST Tax Invoice payload (PRD Section 6.4 & 12).
 */
const getBookingInvoice = async (bookingId, userId) => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      spot: { include: { host: true } },
      seeker: true,
      vehicle: true,
      payments: { orderBy: { createdAt: 'desc' }, take: 1 },
    },
  });
  if (!booking) throw notFound('Booking not found');
  if (booking.seekerId !== userId && booking.spot.hostId !== userId) {
    throw forbidden('Not authorized to access this invoice');
  }

  const latestPayment = booking.payments[0] || null;
  const cgst = roundMoney(booking.gstAmount / 2);
  const sgst = roundMoney(booking.gstAmount - cgst);

  return {
    invoiceNumber: latestPayment?.invoiceNo || `INV-${booking.bookingCode}`,
    issuedAt: latestPayment?.createdAt || booking.createdAt,
    sacCode: '996743', // Parking lot / space rental services
    currency: 'INR',
    supplier: {
      legalName: 'ParkShare Marketplace Pvt. Ltd.',
      city: booking.spot.city,
      note: 'Platform facilitator under marketplace model',
    },
    host: sanitizeUser(booking.spot.host),
    customer: sanitizeUser(booking.seeker),
    booking: {
      id: booking.id,
      bookingCode: booking.bookingCode,
      spotTitle: booking.spot.title,
      address: booking.spot.address,
      vehiclePlate: booking.vehicle.plateNo,
      bookingType: booking.bookingType,
      startTime: booking.startTime,
      endTime: booking.endTime,
      status: booking.status,
    },
    charges: {
      baseAmount: booking.baseAmount,
      overstayAmount: booking.overstayAmount,
      platformServiceFee: booking.serviceFee,
      platformCommission: booking.commission,
      cgst,
      sgst,
      totalGst: booking.gstAmount,
      securityDeposit: booking.depositAmount,
      grandTotal: booking.totalAmount,
    },
    paymentStatus: latestPayment?.status || 'UNPAID',
  };
};

/**
 * RWA / Gate guard QR verification endpoint (PRD Section 3.2 & 4.4).
 */
const verifyQrCheckIn = async (qrPayloadStr) => {
  let parsed;
  try {
    parsed = JSON.parse(qrPayloadStr);
  } catch {
    throw badRequest('Invalid QR payload JSON', null, 'INVALID_QR');
  }

  if (parsed.type !== 'PARKSHARE_CHECKIN' || !parsed.bookingCode || !parsed.token) {
    throw badRequest('Malformed ParkShare check-in QR code', null, 'INVALID_QR');
  }

  const booking = await prisma.booking.findUnique({
    where: { bookingCode: parsed.bookingCode },
    include: {
      spot: { select: { id: true, title: true, societyName: true, tower: true, spotNumber: true } },
      vehicle: { select: { plateNo: true, type: true, makeModel: true, color: true } },
      seeker: true,
    },
  });

  if (!booking) throw notFound('Booking not found for QR code');

  const expectedToken = sha256(`${booking.id}:${booking.bookingCode}:${booking.checkInOtp}`).slice(0, 24);
  if (parsed.token !== expectedToken) {
    throw badRequest('QR verification token mismatch', null, 'INVALID_QR_TOKEN');
  }

  return {
    verified: true,
    bookingId: booking.id,
    bookingCode: booking.bookingCode,
    status: booking.status,
    startTime: booking.startTime,
    endTime: booking.endTime,
    vehicle: booking.vehicle,
    spot: booking.spot,
    seeker: sanitizeUser(booking.seeker),
  };
};

/**
 * Logs EV charging kWh add-on session and adds cost to booking (PRD Section 3.3).
 */
const logEvSession = async (bookingId, userId, { kwhConsumed, meterRef = null, endedAt = null }) => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { spot: { select: { hostId: true, hasEv: true } } },
  });
  if (!booking) throw notFound('Booking not found');
  if (booking.seekerId !== userId && booking.spot.hostId !== userId) {
    throw forbidden('Only booking participants can log an EV charging session');
  }
  if (!booking.spot.hasEv) {
    throw badRequest('EV charging is not enabled for this spot');
  }

  const runtimeConfig = await getRuntimePricingConfig();
  const ratePerKwh = runtimeConfig.evRatePerKwh;
  const totalCost = roundMoney(kwhConsumed * ratePerKwh);

  return prisma.$transaction(async (tx) => {
    const session = await tx.evSession.create({
      data: {
        bookingId,
        kwhConsumed,
        ratePerKwh,
        totalCost,
        meterRef,
        endedAt: endedAt ? new Date(endedAt) : new Date(),
      },
    });

    const updatedBooking = await tx.booking.update({
      where: { id: bookingId },
      data: {
        evChargeAmount: { increment: totalCost },
        totalAmount: { increment: totalCost },
      },
    });

    return { session, evChargeTotal: updatedBooking.evChargeAmount, bookingTotal: updatedBooking.totalAmount };
  });
};

/**
 * Submits a vehicle damage / theft insurance claim attached to a booking (PRD Section 3.3 & 12).
 */
const submitInsuranceClaim = async (bookingId, userId, { incidentType, description, evidence = [], claimAmount = 0 }) => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { spot: { select: { hostId: true } } },
  });
  if (!booking) throw notFound('Booking not found');
  if (booking.seekerId !== userId && booking.spot.hostId !== userId) {
    throw forbidden('Only booking participants can submit an insurance claim');
  }

  const claim = await prisma.insuranceClaim.create({
    data: {
      claimCode: generateShortCode('CLM', 8),
      bookingId,
      claimantId: userId,
      incidentType,
      description,
      evidence: JSON.stringify(evidence),
      claimAmount: roundMoney(claimAmount),
      policyRef: `POL-DEV-${booking.bookingCode}`,
    },
  });

  await notifyAdmins({
    type: 'INSURANCE_CLAIM_SUBMITTED',
    title: `Insurance claim ${claim.claimCode} (${incidentType})`,
    body: description,
    payload: { claimId: claim.id, bookingId, claimAmount },
  });

  return { ...claim, evidence };
};

module.exports = {
  quoteBooking,
  createBooking,
  listBookings,
  getBookingById,
  respondToBookingRequest,
  cancelBooking,
  getCheckInPass,
  verifyQrCheckIn,
  checkIn,
  checkOut,
  confirmCheckOut,
  extendBooking,
  triggerSos,
  getBookingInvoice,
  logEvSession,
  submitInsuranceClaim,
};
