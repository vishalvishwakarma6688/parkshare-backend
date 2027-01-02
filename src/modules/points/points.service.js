const { prisma } = require('../../config');
const { getPointsConfig, adjustPoints, logAudit, sendNotification } = require('../../helpers');
const { notFound, roundMoney } = require('../../utils');

const getMyPoints = async (userId) => {
  const [user, config, transactions] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { pointsBalance: true } }),
    getPointsConfig(),
    prisma.pointTransaction.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
  ]);

  if (!user) throw notFound('User not found');

  return {
    balance: user.pointsBalance,
    inrValue: roundMoney(user.pointsBalance / config.pointsPerRupee),
    config,
    transactions,
  };
};

const adminAdjustPoints = async (adminId, { userId, points, description }, ipAddress = null) => {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true } });
  if (!user) throw notFound('User not found');

  const txn = await prisma.$transaction(async (tx) => {
    const entry = await adjustPoints({
      userId,
      points,
      type: points > 0 ? 'ADMIN_BONUS' : 'ADJUSTMENT',
      description,
      tx,
    });

    await sendNotification({
      userId,
      type: 'POINTS_UPDATED',
      title: points > 0 ? `You earned ${points} ParkCoins!` : 'ParkCoins balance adjusted',
      body: description,
      payload: { points, balanceAfter: entry?.balanceAfter ?? 0 },
      tx,
    });

    return entry;
  });

  await logAudit({
    actorId: adminId,
    action: 'POINTS_ADJUSTED',
    entity: 'User',
    entityId: userId,
    metadata: { points, description },
    ipAddress,
  });

  return txn;
};

module.exports = { getMyPoints, adminAdjustPoints };
