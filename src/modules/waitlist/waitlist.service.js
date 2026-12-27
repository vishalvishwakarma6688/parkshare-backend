const { prisma } = require('../../config');
const { notFound } = require('../../utils');

const createWaitlistEntry = async (userId, payload) =>
  prisma.waitlistEntry.create({
    data: {
      userId,
      label: payload.label || null,
      lat: payload.lat,
      lng: payload.lng,
      radiusKm: payload.radiusKm,
      vehicleSize: payload.vehicleSize || null,
      hasEv: payload.hasEv ?? null,
      maxHourlyPrice: payload.maxHourlyPrice ?? null,
      isActive: true,
    },
  });

const listMyWaitlist = async (userId) =>
  prisma.waitlistEntry.findMany({
    where: { userId, isActive: true },
    orderBy: { createdAt: 'desc' },
  });

const deleteWaitlistEntry = async (userId, id) => {
  const entry = await prisma.waitlistEntry.findUnique({ where: { id } });
  if (!entry || entry.userId !== userId) throw notFound('Waitlist alert not found');

  await prisma.waitlistEntry.delete({ where: { id } });
  return { deleted: true, id };
};

module.exports = { createWaitlistEntry, listMyWaitlist, deleteWaitlistEntry };
