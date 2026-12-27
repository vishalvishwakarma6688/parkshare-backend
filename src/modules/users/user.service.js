const { prisma } = require('../../config');
const { KYC_TYPE, USER_STATUS, ACTIVE_BOOKING_STATUSES } = require('../../constants');
const { sanitizeUser, maskAadhaar, maskUpi, logAudit } = require('../../helpers');
const { encryptField, sha256, notFound, conflict, badRequest } = require('../../utils');

const getProfile = async (userId) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      vehicles: true,
      kycRecords: {
        select: { id: true, type: true, maskedNumber: true, status: true, verifiedAt: true, createdAt: true },
      },
      wallet: { select: { balance: true, hold: true, currency: true } },
    },
  });

  if (!user) throw notFound('User not found');

  return {
    ...sanitizeUser(user, { includeContact: true }),
    hasPayoutMethod: Boolean(user.payoutUpi || user.payoutBank),
    vehicles: user.vehicles,
    kycRecords: user.kycRecords,
    wallet: user.wallet,
  };
};

const updateProfile = async (userId, payload) => {
  const data = {};

  if (payload.name !== undefined) data.name = payload.name;
  if (payload.email !== undefined) data.email = payload.email;
  if (payload.photoUrl !== undefined) data.photoUrl = payload.photoUrl;
  if (payload.role !== undefined) data.role = payload.role;
  if (payload.language !== undefined) data.language = payload.language;
  // Encrypt sensitive payout fields at rest using AES-256-GCM (PRD Section 5.3)
  if (payload.payoutUpi !== undefined) data.payoutUpi = encryptField(payload.payoutUpi);
  if (payload.payoutBank !== undefined) data.payoutBank = encryptField(payload.payoutBank);

  const updated = await prisma.user.update({ where: { id: userId }, data });

  return {
    ...sanitizeUser(updated, { includeContact: true }),
    payoutUpiMasked: payload.payoutUpi ? maskUpi(payload.payoutUpi) : undefined,
  };
};

const addVehicle = async (userId, payload) => {
  const normalizedPlate = payload.plateNo.toUpperCase().replace(/\s+/g, '');

  const existing = await prisma.vehicle.findUnique({ where: { plateNo: normalizedPlate } });
  if (existing) {
    throw conflict('A vehicle with this plate number is already registered');
  }

  return prisma.vehicle.create({
    data: {
      userId,
      plateNo: normalizedPlate,
      type: payload.type,
      makeModel: payload.makeModel || null,
      color: payload.color || null,
      rcDocUrl: payload.rcDocUrl || null,
    },
  });
};

const listVehicles = async (userId) =>
  prisma.vehicle.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });

const submitKyc = async (userId, payload, ipAddress = null) => {
  // Never store raw Aadhaar numbers — only masked display value + hashed/tokenized reference (UIDAI norms)
  const isAadhaar = payload.type === KYC_TYPE.AADHAAR;
  const maskedNumber = isAadhaar
    ? maskAadhaar(payload.referenceNumber)
    : `****${payload.referenceNumber.slice(-4)}`;
  const referenceToken = isAadhaar
    ? `tok_${sha256(`${userId}:${payload.referenceNumber}`).slice(0, 24)}`
    : encryptField(payload.referenceNumber);

  const record = await prisma.kycRecord.create({
    data: {
      userId,
      type: payload.type,
      referenceToken,
      maskedNumber,
      documentUrl: payload.documentUrl || null,
    },
    select: {
      id: true,
      type: true,
      maskedNumber: true,
      documentUrl: true,
      status: true,
      createdAt: true,
    },
  });

  await logAudit({
    actorId: userId,
    action: 'KYC_SUBMITTED',
    entity: 'KycRecord',
    entityId: record.id,
    metadata: { type: payload.type },
    ipAddress,
  });

  return record;
};

const listKyc = async (userId) =>
  prisma.kycRecord.findMany({
    where: { userId },
    select: {
      id: true,
      type: true,
      maskedNumber: true,
      documentUrl: true,
      status: true,
      rejectionNote: true,
      verifiedAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'desc' },
  });

const deleteVehicle = async (userId, vehicleId) => {
  const vehicle = await prisma.vehicle.findUnique({ where: { id: vehicleId } });
  if (!vehicle || vehicle.userId !== userId) throw notFound('Vehicle not found');

  const activeBooking = await prisma.booking.findFirst({
    where: { vehicleId, status: { in: ACTIVE_BOOKING_STATUSES } },
  });
  if (activeBooking) {
    throw badRequest('Cannot remove a vehicle with an active booking');
  }

  await prisma.vehicle.delete({ where: { id: vehicleId } });
  return { deleted: true, vehicleId };
};

const listDevices = async (userId) =>
  prisma.userDevice.findMany({
    where: { userId },
    orderBy: { lastSeenAt: 'desc' },
  });

const removeDevice = async (userId, deviceId) => {
  await prisma.userDevice.deleteMany({ where: { userId, deviceId } });
  await prisma.refreshToken.updateMany({
    where: { userId, deviceId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return { removed: true, deviceId };
};

const blockUser = async (blockerId, { blockedId, reason = null }) => {
  if (blockerId === blockedId) throw badRequest('You cannot block yourself');

  const target = await prisma.user.findUnique({ where: { id: blockedId } });
  if (!target) throw notFound('User not found');

  return prisma.userBlock.upsert({
    where: { blockerId_blockedId: { blockerId, blockedId } },
    update: { reason },
    create: { blockerId, blockedId, reason },
  });
};

const unblockUser = async (blockerId, blockedId) => {
  await prisma.userBlock.deleteMany({ where: { blockerId, blockedId } });
  return { unblocked: true, blockedId };
};

const listBlockedUsers = async (blockerId) => {
  const blocks = await prisma.userBlock.findMany({
    where: { blockerId },
    include: { blocked: true },
    orderBy: { createdAt: 'desc' },
  });
  return blocks.map((b) => ({
    id: b.id,
    reason: b.reason,
    createdAt: b.createdAt,
    user: sanitizeUser(b.blocked),
  }));
};

/**
 * Soft-deletes and anonymizes PII per DPDP Act 2023 right to erasure (PRD Section 5.3 & 12).
 */
const deleteAccount = async (userId, ipAddress = null) => {
  const activeBooking = await prisma.booking.findFirst({
    where: {
      OR: [{ seekerId: userId }, { spot: { hostId: userId } }],
      status: { in: ACTIVE_BOOKING_STATUSES },
    },
  });
  if (activeBooking) {
    throw badRequest('Cannot delete account while active bookings exist');
  }

  const anonymizedPhone = `deleted_${sha256(userId).slice(0, 12)}`;

  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: {
        phone: anonymizedPhone,
        name: 'Deleted User',
        email: null,
        photoUrl: null,
        payoutUpi: null,
        payoutBank: null,
        status: USER_STATUS.DELETED,
        deletedAt: new Date(),
      },
    }),
    prisma.refreshToken.updateMany({ where: { userId }, data: { revokedAt: new Date() } }),
    prisma.userDevice.deleteMany({ where: { userId } }),
  ]);

  await logAudit({
    actorId: userId,
    action: 'ACCOUNT_DELETED_DPDP',
    entity: 'User',
    entityId: userId,
    ipAddress,
  });

  return { deleted: true };
};

module.exports = {
  getProfile,
  updateProfile,
  addVehicle,
  listVehicles,
  deleteVehicle,
  submitKyc,
  listKyc,
  listDevices,
  removeDevice,
  blockUser,
  unblockUser,
  listBlockedUsers,
  deleteAccount,
};
