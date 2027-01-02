const { prisma } = require('../../config');
const {
  SPOT_STATUS,
  DISPUTE_STATUS,
  KYC_STATUS,
  PAYOUT_STATUS,
  PAYMENT_STATUS,
  BOOKING_STATUS,
} = require('../../constants');
const {
  formatSpot,
  sanitizeUser,
  parsePagination,
  buildPaginationMeta,
  recomputeTrustLevel,
  releaseBookingEscrow,
  rewardReferralIfEligible,
  notifyMatchingWaitlistForSpot,
  listConfigs,
  setConfigValue,
  sendNotification,
  logAudit,
} = require('../../helpers');
const { formatDispute } = require('../disputes/dispute.service');
const { roundMoney, notFound, badRequest } = require('../../utils');

const getDashboardMetrics = async () => {
  const [
    totalUsers,
    activeSpots,
    pendingSpots,
    pendingKyc,
    totalBookings,
    openDisputes,
    pendingPayouts,
    revenueAgg,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.spot.count({ where: { status: SPOT_STATUS.ACTIVE } }),
    prisma.spot.count({ where: { status: SPOT_STATUS.PENDING_APPROVAL } }),
    prisma.kycRecord.count({ where: { status: KYC_STATUS.PENDING } }),
    prisma.booking.count(),
    prisma.dispute.count({ where: { status: DISPUTE_STATUS.OPEN } }),
    prisma.payout.count({ where: { status: PAYOUT_STATUS.REQUESTED } }),
    prisma.booking.aggregate({
      where: { status: BOOKING_STATUS.COMPLETED },
      _sum: { totalAmount: true, commission: true, serviceFee: true },
    }),
  ]);

  return {
    users: { total: totalUsers },
    spots: { active: activeSpots, pendingApproval: pendingSpots },
    kyc: { pending: pendingKyc },
    bookings: { total: totalBookings },
    disputes: { open: openDisputes },
    payouts: { pending: pendingPayouts },
    revenue: {
      gmv: roundMoney(revenueAgg._sum.totalAmount || 0),
      commissionEarned: roundMoney(revenueAgg._sum.commission || 0),
      serviceFeesEarned: roundMoney(revenueAgg._sum.serviceFee || 0),
      currency: 'INR',
    },
  };
};

const listPendingListings = async (query) => {
  const { page, limit, skip } = parsePagination(query);

  const [spots, total] = await Promise.all([
    prisma.spot.findMany({
      where: { status: SPOT_STATUS.PENDING_APPROVAL },
      include: { host: true, pricing: true },
      orderBy: { createdAt: 'asc' },
      skip,
      take: limit,
    }),
    prisma.spot.count({ where: { status: SPOT_STATUS.PENDING_APPROVAL } }),
  ]);

  return {
    items: spots.map((s) => formatSpot(s, { includeSensitive: true })),
    pagination: buildPaginationMeta({ total, page, limit }),
  };
};

const listAllListings = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query);
  const keyword = query.q ? String(query.q).trim() : '';
  const where = {
    ...(query.status && { status: query.status }),
    ...(keyword && {
      OR: [
        { title: { contains: keyword } },
        { societyName: { contains: keyword } },
        { address: { contains: keyword } },
        { city: { contains: keyword } },
      ],
    }),
  };

  const [spots, total] = await Promise.all([
    prisma.spot.findMany({
      where,
      include: { host: true, pricing: true },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.spot.count({ where }),
  ]);

  return {
    items: spots.map((s) => formatSpot(s, { includeSensitive: true })),
    pagination: buildPaginationMeta({ total, page, limit }),
  };
};

const updateListingStatus = async (spotId, adminId, { status, reason = null }, ipAddress = null) => {
  const spot = await prisma.spot.findUnique({ where: { id: spotId } });
  if (!spot) throw notFound('Listing not found');

  const updated = await prisma.spot.update({
    where: { id: spotId },
    data: {
      status,
      ...(status === SPOT_STATUS.REJECTED ? { rejectionReason: reason } : { rejectionReason: null }),
    },
    include: { host: true, pricing: true },
  });

  await sendNotification({
    userId: spot.hostId,
    type: 'LISTING_STATUS_UPDATED',
    title: `Listing "${spot.title}" marked ${status}`,
    body: reason || `An administrator updated your listing status to ${status}.`,
    payload: { spotId, status },
  });

  await logAudit({
    actorId: adminId,
    action: 'LISTING_STATUS_UPDATED',
    entity: 'Spot',
    entityId: spotId,
    metadata: { status, reason },
    ipAddress,
  });

  return formatSpot(updated, { includeSensitive: true });
};

const approveListing = async (spotId, adminId, ipAddress = null) => {
  const spot = await prisma.spot.findUnique({ where: { id: spotId } });
  if (!spot) throw notFound('Listing not found');

  const updated = await prisma.$transaction(async (tx) => {
    const approvedSpot = await tx.spot.update({
      where: { id: spotId },
      data: { status: SPOT_STATUS.ACTIVE, rejectionReason: null },
    });

    await recomputeTrustLevel(spot.hostId, tx);
    await rewardReferralIfEligible(spot.hostId, 'HOST_ONBOARD', tx);

    await sendNotification({
      userId: spot.hostId,
      type: 'LISTING_APPROVED',
      title: 'Your parking spot is live!',
      body: `"${spot.title}" has been approved and is now visible to seekers.`,
      payload: { spotId },
      tx,
    });

    return approvedSpot;
  });

  // Notify waitlisted seekers near the newly approved spot
  const fullSpot = await prisma.spot.findUnique({ where: { id: spotId }, include: { pricing: true } });
  if (fullSpot) notifyMatchingWaitlistForSpot(fullSpot);

  await logAudit({
    actorId: adminId,
    action: 'LISTING_APPROVED',
    entity: 'Spot',
    entityId: spotId,
    ipAddress,
  });

  return formatSpot(updated, { includeSensitive: true });
};

const rejectListing = async (spotId, adminId, reason, ipAddress = null) => {
  const spot = await prisma.spot.findUnique({ where: { id: spotId } });
  if (!spot) throw notFound('Listing not found');

  const updated = await prisma.spot.update({
    where: { id: spotId },
    data: { status: SPOT_STATUS.REJECTED, rejectionReason: reason },
  });

  await sendNotification({
    userId: spot.hostId,
    type: 'LISTING_REJECTED',
    title: 'Listing requires changes',
    body: `"${spot.title}" was rejected: ${reason}`,
    payload: { spotId, reason },
  });

  await logAudit({
    actorId: adminId,
    action: 'LISTING_REJECTED',
    entity: 'Spot',
    entityId: spotId,
    metadata: { reason },
    ipAddress,
  });

  return formatSpot(updated, { includeSensitive: true });
};

const listPendingKyc = async (query) => {
  const { page, limit, skip } = parsePagination(query);

  const [records, total] = await Promise.all([
    prisma.kycRecord.findMany({
      where: { status: KYC_STATUS.PENDING },
      include: { user: true },
      orderBy: { createdAt: 'asc' },
      skip,
      take: limit,
    }),
    prisma.kycRecord.count({ where: { status: KYC_STATUS.PENDING } }),
  ]);

  return {
    items: records.map((r) => ({
      id: r.id,
      type: r.type,
      maskedNumber: r.maskedNumber,
      documentUrl: r.documentUrl,
      status: r.status,
      createdAt: r.createdAt,
      user: sanitizeUser(r.user, { includeContact: true }),
    })),
    pagination: buildPaginationMeta({ total, page, limit }),
  };
};

const approveKyc = async (kycId, adminId, ipAddress = null) => {
  const record = await prisma.kycRecord.findUnique({ where: { id: kycId } });
  if (!record) throw notFound('KYC record not found');

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.kycRecord.update({
      where: { id: kycId },
      data: { status: KYC_STATUS.APPROVED, verifiedAt: new Date(), rejectionNote: null },
      select: { id: true, userId: true, type: true, maskedNumber: true, status: true, verifiedAt: true },
    });

    await recomputeTrustLevel(record.userId, tx);

    await sendNotification({
      userId: record.userId,
      type: 'KYC_APPROVED',
      title: 'Verification approved',
      body: `Your ${record.type} verification has been approved.`,
      payload: { kycId, type: record.type },
      tx,
    });

    return res;
  });

  await logAudit({
    actorId: adminId,
    action: 'KYC_APPROVED',
    entity: 'KycRecord',
    entityId: kycId,
    metadata: { userId: record.userId, type: record.type },
    ipAddress,
  });

  return updated;
};

const rejectKyc = async (kycId, adminId, note, ipAddress = null) => {
  const record = await prisma.kycRecord.findUnique({ where: { id: kycId } });
  if (!record) throw notFound('KYC record not found');

  const updated = await prisma.kycRecord.update({
    where: { id: kycId },
    data: { status: KYC_STATUS.REJECTED, rejectionNote: note },
    select: { id: true, userId: true, type: true, maskedNumber: true, status: true, rejectionNote: true },
  });

  await sendNotification({
    userId: record.userId,
    type: 'KYC_REJECTED',
    title: 'Verification needs re-submission',
    body: `Your ${record.type} verification was rejected: ${note}`,
    payload: { kycId, type: record.type },
  });

  await logAudit({
    actorId: adminId,
    action: 'KYC_REJECTED',
    entity: 'KycRecord',
    entityId: kycId,
    metadata: { userId: record.userId, note },
    ipAddress,
  });

  return updated;
};

const listBookings = async (query) => {
  const { page, limit, skip } = parsePagination(query);
  const where = query.status ? { status: query.status } : {};

  const [bookings, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      include: {
        spot: { select: { id: true, title: true, city: true, hostId: true } },
        seeker: true,
        vehicle: { select: { plateNo: true, type: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.booking.count({ where }),
  ]);

  return {
    items: bookings.map((b) => ({ ...b, seeker: sanitizeUser(b.seeker, { includeContact: true }) })),
    pagination: buildPaginationMeta({ total, page, limit }),
  };
};

const listPayouts = async (query) => {
  const { page, limit, skip } = parsePagination(query);
  const where = query.status ? { status: query.status } : {};

  const [payouts, total] = await Promise.all([
    prisma.payout.findMany({
      where,
      include: { host: true },
      orderBy: { requestedAt: 'asc' },
      skip,
      take: limit,
    }),
    prisma.payout.count({ where }),
  ]);

  return {
    items: payouts.map((p) => ({ ...p, host: sanitizeUser(p.host, { includeContact: true }) })),
    pagination: buildPaginationMeta({ total, page, limit }),
  };
};

const processPayout = async (payoutId, adminId, { status, bankRef = null, failureNote = null }, ipAddress = null) => {
  const payout = await prisma.payout.findUnique({ where: { id: payoutId } });
  if (!payout) throw notFound('Payout not found');
  if (payout.status === PAYOUT_STATUS.PAID) {
    throw badRequest('Payout has already been marked as PAID');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.payout.update({
      where: { id: payoutId },
      data: {
        status,
        ...(bankRef && { bankRef }),
        ...(failureNote && { failureNote }),
        ...(status === PAYOUT_STATUS.PAID && { paidAt: new Date() }),
      },
    });

    // Refund wallet balance if payout failed
    if (status === PAYOUT_STATUS.FAILED) {
      await tx.wallet.update({
        where: { userId: payout.hostId },
        data: { balance: { increment: payout.amount } },
      });
    }

    await sendNotification({
      userId: payout.hostId,
      type: status === PAYOUT_STATUS.PAID ? 'PAYOUT_PAID' : 'PAYOUT_UPDATE',
      title: `Payout ${status.toLowerCase()}`,
      body:
        status === PAYOUT_STATUS.PAID
          ? `Your payout of ₹${payout.amount} has been processed (ref: ${bankRef || 'N/A'}).`
          : `Your payout of ₹${payout.amount} status changed to ${status}.${failureNote ? ` Note: ${failureNote}` : ''}`,
      payload: { payoutId, status, bankRef },
      tx,
    });

    return res;
  });

  await logAudit({
    actorId: adminId,
    action: 'PAYOUT_PROCESSED',
    entity: 'Payout',
    entityId: payoutId,
    metadata: { status, bankRef, failureNote },
    ipAddress,
  });

  return updated;
};

const listDisputes = async (query) => {
  const { page, limit, skip } = parsePagination(query);
  const where = query.status ? { status: query.status } : {};

  const [disputes, total] = await Promise.all([
    prisma.dispute.findMany({
      where,
      include: { booking: { select: { id: true, bookingCode: true, totalAmount: true } }, raiser: true },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.dispute.count({ where }),
  ]);

  return {
    items: disputes.map((d) => ({ ...formatDispute(d), raiser: sanitizeUser(d.raiser) })),
    pagination: buildPaginationMeta({ total, page, limit }),
  };
};

const resolveDispute = async (
  disputeId,
  adminId,
  { status, resolution, releaseToHost = false, refundSeeker = false },
  ipAddress = null
) => {
  const dispute = await prisma.dispute.findUnique({
    where: { id: disputeId },
    include: { booking: { include: { spot: { select: { hostId: true } } } } },
  });
  if (!dispute) throw notFound('Dispute not found');

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.dispute.update({
      where: { id: disputeId },
      data: {
        status,
        resolution,
        resolvedBy: adminId,
        resolvedAt: new Date(),
      },
    });

    if (refundSeeker) {
      await tx.payment.updateMany({
        where: { bookingId: dispute.bookingId, status: { in: [PAYMENT_STATUS.HELD, PAYMENT_STATUS.CAPTURED] } },
        data: { status: PAYMENT_STATUS.REFUNDED, refundAmount: dispute.booking.totalAmount },
      });
      await tx.booking.update({
        where: { id: dispute.bookingId },
        data: { status: BOOKING_STATUS.CANCELLED_BY_HOST, cancelReason: `Dispute refund: ${resolution}` },
      });
    } else if (releaseToHost) {
      await releaseBookingEscrow(dispute.bookingId, { tx, confirmedBy: 'ADMIN' });
    }

    await Promise.all([
      sendNotification({
        userId: dispute.booking.seekerId,
        type: 'DISPUTE_UPDATED',
        title: `Dispute ${status.toLowerCase()}`,
        body: `Dispute on ${dispute.booking.bookingCode} resolved: ${resolution}`,
        payload: { disputeId },
        tx,
      }),
      sendNotification({
        userId: dispute.booking.spot.hostId,
        type: 'DISPUTE_UPDATED',
        title: `Dispute ${status.toLowerCase()}`,
        body: `Dispute on ${dispute.booking.bookingCode} resolved: ${resolution}`,
        payload: { disputeId },
        tx,
      }),
    ]);

    return res;
  });

  await logAudit({
    actorId: adminId,
    action: 'DISPUTE_RESOLVED',
    entity: 'Dispute',
    entityId: disputeId,
    metadata: { status, resolution, releaseToHost, refundSeeker },
    ipAddress,
  });

  return formatDispute(updated);
};

const listUsers = async (query) => {
  const { page, limit, skip } = parsePagination(query);
  const [users, total] = await Promise.all([
    prisma.user.findMany({ orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.user.count(),
  ]);

  return {
    items: users.map((user) => sanitizeUser(user, { includeContact: true })),
    pagination: buildPaginationMeta({ total, page, limit }),
  };
};

const updateUserStatus = async (userId, adminId, { status, reason = null }, ipAddress = null) => {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw notFound('User not found');

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { status },
  });

  if (status !== 'ACTIVE') {
    await prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  await logAudit({
    actorId: adminId,
    action: 'USER_STATUS_CHANGED',
    entity: 'User',
    entityId: userId,
    metadata: { status, reason },
    ipAddress,
  });

  return sanitizeUser(updated, { includeContact: true });
};

const listAuditLogs = async (query) => {
  const { page, limit, skip } = parsePagination(query);
  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      include: { actor: { select: { id: true, name: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.auditLog.count(),
  ]);

  return {
    items: logs,
    pagination: buildPaginationMeta({ total, page, limit }),
  };
};

const getPlatformConfigs = async () => listConfigs({ publicOnly: false });

const updatePlatformConfig = async (key, adminId, payload, ipAddress = null) => {
  const updated = await setConfigValue({
    key,
    value: payload.value,
    description: payload.description ?? null,
    isPublic: payload.isPublic ?? true,
    updatedBy: adminId,
  });

  await logAudit({
    actorId: adminId,
    action: 'PLATFORM_CONFIG_UPDATED',
    entity: 'PlatformConfig',
    entityId: key,
    metadata: { value: payload.value },
    ipAddress,
  });

  return updated;
};

const listSupportTickets = async (query) => {
  const { page, limit, skip } = parsePagination(query);
  const where = query.status ? { status: query.status } : {};

  const [tickets, total] = await Promise.all([
    prisma.supportTicket.findMany({
      where,
      include: { user: true },
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
      skip,
      take: limit,
    }),
    prisma.supportTicket.count({ where }),
  ]);

  return {
    items: tickets.map((t) => ({ ...t, user: sanitizeUser(t.user, { includeContact: true }) })),
    pagination: buildPaginationMeta({ total, page, limit }),
  };
};

const updateSupportTicket = async (ticketId, adminId, { status, adminReply = null }, ipAddress = null) => {
  const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
  if (!ticket) throw notFound('Support ticket not found');

  const updated = await prisma.supportTicket.update({
    where: { id: ticketId },
    data: {
      status,
      ...(adminReply && { adminReply }),
      assignedTo: adminId,
      ...(status === 'RESOLVED' || status === 'CLOSED' ? { resolvedAt: new Date() } : {}),
    },
  });

  await sendNotification({
    userId: ticket.userId,
    type: 'SUPPORT_TICKET_UPDATED',
    title: `Ticket ${ticket.ticketCode}: ${status}`,
    body: adminReply || `Your support ticket status is now ${status}.`,
    payload: { ticketId, status },
  });

  await logAudit({
    actorId: adminId,
    action: 'SUPPORT_TICKET_UPDATED',
    entity: 'SupportTicket',
    entityId: ticketId,
    metadata: { status },
    ipAddress,
  });

  return updated;
};

const listFlaggedReviews = async () =>
  prisma.review.findMany({
    where: { isFlagged: true },
    include: { reviewer: { select: { id: true, name: true } }, reviewee: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'desc' },
  });

const moderateReview = async (reviewId, adminId, action, ipAddress = null) => {
  const review = await prisma.review.findUnique({ where: { id: reviewId } });
  if (!review) throw notFound('Review not found');

  if (action === 'DELETE') {
    await prisma.review.delete({ where: { id: reviewId } });
    await logAudit({ actorId: adminId, action: 'REVIEW_DELETED', entity: 'Review', entityId: reviewId, ipAddress });
    return { moderated: true, action: 'DELETE', reviewId };
  }

  const updated = await prisma.review.update({
    where: { id: reviewId },
    data: { isFlagged: false },
  });
  await logAudit({ actorId: adminId, action: 'REVIEW_APPROVED', entity: 'Review', entityId: reviewId, ipAddress });
  return updated;
};

const createFaq = async (payload) => prisma.faqItem.create({ data: payload });

const deleteFaq = async (id) => {
  await prisma.faqItem.delete({ where: { id } });
  return { deleted: true, id };
};

const listInsuranceClaims = async (query = {}) => {
  const claims = await prisma.insuranceClaim.findMany({
    where: query.status ? { status: query.status } : {},
    include: { booking: { select: { id: true, bookingCode: true } }, claimant: true },
    orderBy: { createdAt: 'desc' },
  });
  return claims.map((c) => ({
    ...c,
    evidence: JSON.parse(c.evidence || '[]'),
    claimant: sanitizeUser(c.claimant, { includeContact: true }),
  }));
};

const updateInsuranceClaim = async (claimId, adminId, { status, adminNote = null }, ipAddress = null) => {
  const claim = await prisma.insuranceClaim.findUnique({ where: { id: claimId } });
  if (!claim) throw notFound('Insurance claim not found');

  const updated = await prisma.insuranceClaim.update({
    where: { id: claimId },
    data: {
      status,
      ...(adminNote && { adminNote }),
      ...(status === 'APPROVED' || status === 'REJECTED' || status === 'PAID' ? { resolvedAt: new Date() } : {}),
    },
  });

  await sendNotification({
    userId: claim.claimantId,
    type: 'INSURANCE_CLAIM_UPDATED',
    title: `Insurance claim ${claim.claimCode}: ${status}`,
    body: adminNote || `Your claim status has been updated to ${status}.`,
    payload: { claimId, status },
  });

  await logAudit({
    actorId: adminId,
    action: 'INSURANCE_CLAIM_UPDATED',
    entity: 'InsuranceClaim',
    entityId: claimId,
    metadata: { status, adminNote },
    ipAddress,
  });

  return updated;
};

const listReferrals = async () => {
  const referrals = await prisma.referral.findMany({
    include: {
      referrer: true,
      referred: true,
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  const rewarded = referrals.filter((r) => r.status === 'REWARDED');
  const pending = referrals.filter((r) => r.status === 'PENDING');
  const totalRewardedAmount = roundMoney(rewarded.reduce((sum, r) => sum + (r.rewardAmount || 0), 0));

  return {
    summary: {
      total: referrals.length,
      rewarded: rewarded.length,
      pending: pending.length,
      totalRewardedAmount,
    },
    items: referrals.map((r) => ({
      ...r,
      referrer: sanitizeUser(r.referrer, { includeContact: true }),
      referred: sanitizeUser(r.referred, { includeContact: true }),
    })),
  };
};

module.exports = {
  getDashboardMetrics,
  listPendingListings,
  listAllListings,
  updateListingStatus,
  approveListing,
  rejectListing,
  listPendingKyc,
  approveKyc,
  rejectKyc,
  listBookings,
  listPayouts,
  processPayout,
  listDisputes,
  resolveDispute,
  listUsers,
  updateUserStatus,
  listAuditLogs,
  getPlatformConfigs,
  updatePlatformConfig,
  listSupportTickets,
  updateSupportTicket,
  listFlaggedReviews,
  moderateReview,
  createFaq,
  deleteFaq,
  listInsuranceClaims,
  updateInsuranceClaim,
  listReferrals,
};
