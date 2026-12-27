const { prisma } = require('../config/database');
const { REFERRAL_STATUS } = require('../constants');
const { generateShortCode } = require('../utils/crypto');
const { logger } = require('../utils/logger');
const { sendNotification } = require('./notification.helper');

const ensureReferralCode = async (userId) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, referralCode: true },
  });
  if (!user) return null;
  if (user.referralCode) return user.referralCode;

  const code = generateShortCode('PKR', 6);
  await prisma.user.update({ where: { id: userId }, data: { referralCode: code } });
  return code;
};

/**
 * Credits referrer wallet when their referred user completes a qualifying milestone
 * (first approved spot for HOST_ONBOARD, or first completed booking for FIRST_BOOKING).
 */
const rewardReferralIfEligible = async (referredUserId, rewardType = 'HOST_ONBOARD', tx = null) => {
  const client = tx || prisma;
  try {
    const referral = await client.referral.findUnique({
      where: { referredUserId },
    });

    if (!referral || referral.status !== REFERRAL_STATUS.PENDING) return null;

    const updated = await client.referral.update({
      where: { id: referral.id },
      data: {
        status: REFERRAL_STATUS.REWARDED,
        rewardType,
        rewardedAt: new Date(),
      },
    });

    await client.wallet.upsert({
      where: { userId: referral.referrerId },
      update: { balance: { increment: referral.rewardAmount } },
      create: { userId: referral.referrerId, balance: referral.rewardAmount, hold: 0, currency: 'INR' },
    });

    await sendNotification({
      userId: referral.referrerId,
      type: 'REFERRAL_REWARDED',
      title: `You earned ₹${referral.rewardAmount} referral bonus!`,
      body: `Your referral bonus (${rewardType}) has been credited to your ParkShare wallet.`,
      payload: { referralId: referral.id, amount: referral.rewardAmount },
      tx: client,
    });

    logger.info(`Referral rewarded: referrer=${referral.referrerId} amount=${referral.rewardAmount}`);
    return updated;
  } catch (err) {
    logger.error('Failed to reward referral', { referredUserId, error: err.message });
    return null;
  }
};

module.exports = {
  ensureReferralCode,
  rewardReferralIfEligible,
};
