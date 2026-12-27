const { prisma } = require('../../config');
const { BOOKING_STATUS, SPOT_STATUS } = require('../../constants');
const { generateRandomToken, notFound } = require('../../utils');

const createSociety = async (payload) =>
  prisma.society.create({
    data: {
      ...payload,
      gateApiKey: `gate_${generateRandomToken(16)}`,
    },
  });

const listSocieties = async (query = {}) =>
  prisma.society.findMany({
    where: query.city ? { city: query.city } : {},
    include: { _count: { select: { spots: true } } },
    orderBy: { createdAt: 'desc' },
  });

const getSocietyDashboard = async (societyId) => {
  const society = await prisma.society.findUnique({
    where: { id: societyId },
    include: { _count: { select: { spots: true } } },
  });
  if (!society) throw notFound('Society not found');

  const [activeOutsideVehicles, todayBookings, pendingSpotApprovals] = await Promise.all([
    prisma.booking.count({
      where: { spot: { societyId }, status: BOOKING_STATUS.CHECKED_IN },
    }),
    prisma.booking.count({
      where: {
        spot: { societyId },
        startTime: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
      },
    }),
    prisma.spot.count({
      where: { societyId, status: SPOT_STATUS.PENDING_APPROVAL },
    }),
  ]);

  return {
    society,
    quota: {
      maxOutsideVehicles: society.maxOutsideVehicles,
      currentlyInside: activeOutsideVehicles,
      availableQuota: Math.max(0, society.maxOutsideVehicles - activeOutsideVehicles),
    },
    metrics: {
      totalSpots: society._count.spots,
      todayBookings,
      pendingSpotApprovals,
    },
  };
};

const updateSociety = async (societyId, payload) => {
  const existing = await prisma.society.findUnique({ where: { id: societyId } });
  if (!existing) throw notFound('Society not found');
  return prisma.society.update({ where: { id: societyId }, data: payload });
};

module.exports = {
  createSociety,
  listSocieties,
  getSocietyDashboard,
  updateSociety,
};
