const { prisma } = require('../config/database');
const { getConfigValue } = require('./config.helper');
const { roundMoney } = require('../utils/json');

/**
 * Loads live loyalty point settings from PlatformConfig (with safe defaults).
 */
const getPointsConfig = async () => {
  const [earnPercent, pointsPerRupee, maxRedeemPercent, reviewBonus] = await Promise.all([
    getConfigValue('points_earn_percent', 5),
    getConfigValue('points_per_rupee', 10),
    getConfigValue('points_max_redeem_percent', 25),
    getConfigValue('points_review_bonus', 25),
  ]);

  return {
    earnPercent: Math.max(0, Number(earnPercent) || 5),
    pointsPerRupee: Math.max(1, Number(pointsPerRupee) || 10),
    maxRedeemPercent: Math.max(0, Math.min(100, Number(maxRedeemPercent) || 25)),
    reviewBonus: Math.max(0, Math.round(Number(reviewBonus) || 25)),
  };
};

/**
 * Atomically adjusts a user's points balance and records an immutable ledger entry.
 */
const adjustPoints = async ({ userId, points, type, description, bookingId = null, tx = prisma }) => {
  const delta = Math.round(Number(points) || 0);
  if (delta === 0) return null;

  const user = await tx.user.update({
    where: { id: userId },
    data: { pointsBalance: { increment: delta } },
    select: { pointsBalance: true },
  });

  const safeBalance = Math.max(0, user.pointsBalance);
  if (user.pointsBalance < 0) {
    await tx.user.update({
      where: { id: userId },
      data: { pointsBalance: 0 },
    });
  }

  return tx.pointTransaction.create({
    data: {
      userId,
      bookingId,
      points: delta,
      type,
      description,
      balanceAfter: safeBalance,
    },
  });
};

/**
 * Computes maximum redeemable points and INR discount for a given booking subtotal.
 */
const calculatePointsRedemption = ({ userBalance, baseAmount, config }) => {
  const available = Math.max(0, Math.floor(Number(userBalance) || 0));
  if (available <= 0 || baseAmount <= 0) {
    return { pointsUsed: 0, pointsDiscount: 0 };
  }

  const maxDiscountInr = (baseAmount * config.maxRedeemPercent) / 100;
  const maxPointsAllowed = Math.floor(maxDiscountInr * config.pointsPerRupee);
  const pointsUsed = Math.min(available, maxPointsAllowed);
  const pointsDiscount = roundMoney(pointsUsed / config.pointsPerRupee);

  return { pointsUsed, pointsDiscount };
};

module.exports = {
  getPointsConfig,
  adjustPoints,
  calculatePointsRedemption,
};
