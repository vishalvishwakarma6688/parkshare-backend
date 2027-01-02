const { prisma } = require('../../config');
const { BOOKING_STATUS } = require('../../constants');
const { logAudit } = require('../../helpers');
const { badRequest, conflict, notFound, roundMoney } = require('../../utils');

/**
 * Validates a promo code against all rules and computes the discount amount.
 * Discount is capped at baseAmount and never reduces hostPayout (platform subsidized).
 */
const validateAndComputeCoupon = async ({
  code,
  userId = null,
  baseAmount,
  bookingType = 'HOURLY',
  tx = prisma,
}) => {
  const normalizedCode = String(code || '').trim().toUpperCase();
  if (!normalizedCode) {
    throw badRequest('Coupon code is required', null, 'COUPON_REQUIRED');
  }

  const coupon = await tx.coupon.findUnique({ where: { code: normalizedCode } });
  if (!coupon || !coupon.isActive) {
    throw notFound('Invalid or inactive coupon code', 'COUPON_INVALID');
  }

  const now = new Date();
  if (coupon.validFrom && now < coupon.validFrom) {
    throw badRequest('This coupon is not active yet', null, 'COUPON_NOT_STARTED');
  }
  if (coupon.validTo && now > coupon.validTo) {
    throw badRequest('This coupon has expired', null, 'COUPON_EXPIRED');
  }
  if (coupon.applicableTo !== 'ALL' && coupon.applicableTo !== bookingType) {
    throw badRequest(
      `This coupon applies only to ${coupon.applicableTo.toLowerCase()} bookings`,
      null,
      'COUPON_PLAN_MISMATCH'
    );
  }
  if (baseAmount < coupon.minOrderAmount) {
    throw badRequest(
      `Minimum booking amount of ₹${coupon.minOrderAmount} required for ${coupon.code}`,
      null,
      'COUPON_MIN_AMOUNT'
    );
  }
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
    throw badRequest('This coupon has reached its maximum usage limit', null, 'COUPON_EXHAUSTED');
  }

  if (userId) {
    const userUses = await tx.couponRedemption.count({
      where: { couponId: coupon.id, userId },
    });
    if (userUses >= coupon.perUserLimit) {
      throw badRequest(
        'You have already reached the usage limit for this coupon',
        null,
        'COUPON_USER_LIMIT'
      );
    }

    if (coupon.firstBookingOnly) {
      const priorBookings = await tx.booking.count({
        where: {
          seekerId: userId,
          status: {
            notIn: [BOOKING_STATUS.CANCELLED_BY_SEEKER, BOOKING_STATUS.CANCELLED_BY_HOST, BOOKING_STATUS.EXPIRED],
          },
        },
      });
      if (priorBookings > 0) {
        throw badRequest(
          'This coupon is valid only for your first booking',
          null,
          'COUPON_FIRST_BOOKING_ONLY'
        );
      }
    }
  }

  let discountAmount = 0;
  if (coupon.discountType === 'PERCENT') {
    discountAmount = (baseAmount * coupon.discountValue) / 100;
    if (coupon.maxDiscount !== null && coupon.maxDiscount > 0) {
      discountAmount = Math.min(discountAmount, coupon.maxDiscount);
    }
  } else {
    discountAmount = coupon.discountValue;
  }

  discountAmount = roundMoney(Math.min(discountAmount, baseAmount));

  return {
    coupon,
    discountAmount,
  };
};

const listActiveCoupons = async () => {
  const now = new Date();
  return prisma.coupon.findMany({
    where: {
      isActive: true,
      validFrom: { lte: now },
      OR: [{ validTo: null }, { validTo: { gte: now } }],
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      code: true,
      title: true,
      description: true,
      discountType: true,
      discountValue: true,
      maxDiscount: true,
      minOrderAmount: true,
      applicableTo: true,
      firstBookingOnly: true,
      validTo: true,
    },
  });
};

const previewCoupon = async (userId, { code, baseAmount, bookingType }) => {
  const { coupon, discountAmount } = await validateAndComputeCoupon({
    code,
    userId,
    baseAmount,
    bookingType,
  });
  return {
    code: coupon.code,
    title: coupon.title,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    discountAmount,
    finalBaseAmount: roundMoney(baseAmount - discountAmount),
  };
};

const listAllCoupons = async () =>
  prisma.coupon.findMany({
    orderBy: { createdAt: 'desc' },
    include: { _count: { select: { redemptions: true } } },
  });

const createCoupon = async (adminId, payload, ipAddress = null) => {
  const existing = await prisma.coupon.findUnique({ where: { code: payload.code } });
  if (existing) {
    throw conflict(`Coupon code "${payload.code}" already exists`);
  }

  if (payload.discountType === 'PERCENT' && payload.discountValue > 100) {
    throw badRequest('Percent discount cannot exceed 100%');
  }

  const coupon = await prisma.coupon.create({
    data: {
      code: payload.code,
      title: payload.title,
      description: payload.description ?? null,
      discountType: payload.discountType,
      discountValue: payload.discountValue,
      maxDiscount: payload.maxDiscount ?? null,
      minOrderAmount: payload.minOrderAmount ?? 0,
      applicableTo: payload.applicableTo ?? 'ALL',
      firstBookingOnly: payload.firstBookingOnly ?? false,
      usageLimit: payload.usageLimit ?? null,
      perUserLimit: payload.perUserLimit ?? 1,
      validFrom: payload.validFrom ? new Date(payload.validFrom) : new Date(),
      validTo: payload.validTo ? new Date(payload.validTo) : null,
      isActive: payload.isActive ?? true,
    },
  });

  await logAudit({
    actorId: adminId,
    action: 'COUPON_CREATED',
    entity: 'Coupon',
    entityId: coupon.id,
    metadata: { code: coupon.code, discountType: coupon.discountType, discountValue: coupon.discountValue },
    ipAddress,
  });

  return coupon;
};

const updateCoupon = async (id, adminId, payload, ipAddress = null) => {
  const existing = await prisma.coupon.findUnique({ where: { id } });
  if (!existing) throw notFound('Coupon not found');

  const updated = await prisma.coupon.update({
    where: { id },
    data: {
      ...payload,
      ...(payload.validTo !== undefined && {
        validTo: payload.validTo ? new Date(payload.validTo) : null,
      }),
    },
  });

  await logAudit({
    actorId: adminId,
    action: 'COUPON_UPDATED',
    entity: 'Coupon',
    entityId: id,
    metadata: payload,
    ipAddress,
  });

  return updated;
};

const deleteCoupon = async (id, adminId, ipAddress = null) => {
  const existing = await prisma.coupon.findUnique({ where: { id } });
  if (!existing) throw notFound('Coupon not found');

  await prisma.coupon.delete({ where: { id } });
  await logAudit({
    actorId: adminId,
    action: 'COUPON_DELETED',
    entity: 'Coupon',
    entityId: id,
    metadata: { code: existing.code },
    ipAddress,
  });

  return { deleted: true, id };
};

module.exports = {
  validateAndComputeCoupon,
  listActiveCoupons,
  previewCoupon,
  listAllCoupons,
  createCoupon,
  updateCoupon,
  deleteCoupon,
};
