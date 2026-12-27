const { prisma } = require('../../config');
const { REFERRAL_STATUS } = require('../../constants');
const { ensureReferralCode, computeHostBadges, getConfigValue, sanitizeUser } = require('../../helpers');
const { badRequest, notFound, conflict } = require('../../utils');

const getMyReferralInfo = async (userId) => {
  const referralCode = await ensureReferralCode(userId);
  const rewardAmount = await getConfigValue('referral_reward_inr', 200);

  const referrals = await prisma.referral.findMany({
    where: { referrerId: userId },
    include: { referredUser: true },
    orderBy: { createdAt: 'desc' },
  });

  const totalEarned = referrals
    .filter((r) => r.status === REFERRAL_STATUS.REWARDED)
    .reduce((sum, r) => sum + r.rewardAmount, 0);

  return {
    referralCode,
    rewardPerReferral: rewardAmount,
    stats: {
      totalReferred: referrals.length,
      rewardedCount: referrals.filter((r) => r.status === REFERRAL_STATUS.REWARDED).length,
      pendingCount: referrals.filter((r) => r.status === REFERRAL_STATUS.PENDING).length,
      totalEarned,
    },
    referrals: referrals.map((r) => ({
      id: r.id,
      status: r.status,
      rewardType: r.rewardType,
      rewardAmount: r.rewardAmount,
      rewardedAt: r.rewardedAt,
      createdAt: r.createdAt,
      user: sanitizeUser(r.referredUser),
    })),
  };
};

const applyReferralCode = async (userId, rawCode) => {
  const code = rawCode.toUpperCase();

  const existing = await prisma.referral.findUnique({ where: { referredUserId: userId } });
  if (existing) throw conflict('A referral code has already been applied to your account');

  const referrer = await prisma.user.findUnique({ where: { referralCode: code } });
  if (!referrer) throw notFound('Invalid referral code');
  if (referrer.id === userId) throw badRequest('You cannot apply your own referral code');

  const rewardAmount = await getConfigValue('referral_reward_inr', 200);

  const referral = await prisma.$transaction(async (tx) => {
    const created = await tx.referral.create({
      data: {
        referrerId: referrer.id,
        referredUserId: userId,
        referralCode: code,
        rewardAmount: Number(rewardAmount) || 200,
        status: REFERRAL_STATUS.PENDING,
      },
    });

    await tx.user.update({
      where: { id: userId },
      data: { referredBy: referrer.id },
    });

    return created;
  });

  return referral;
};

const getHostBadges = async (hostId) => {
  const badges = await computeHostBadges(hostId);
  return { hostId, badges };
};

module.exports = { getMyReferralInfo, applyReferralCode, getHostBadges };
