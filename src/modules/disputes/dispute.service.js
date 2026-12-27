const { prisma } = require('../../config');
const { BOOKING_STATUS, DISPUTE_STATUS } = require('../../constants');
const { logAudit, sendNotification, notifyAdmins } = require('../../helpers');
const { stringifyJsonSafe, parseJsonSafe, notFound, forbidden } = require('../../utils');

const formatDispute = (dispute) => ({
  ...dispute,
  evidence: parseJsonSafe(dispute.evidence, []),
});

const createDispute = async ({ bookingId, raisedBy, reason, description, evidence = [], ipAddress = null }) => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { spot: { select: { hostId: true } } },
  });

  if (!booking) throw notFound('Booking not found');
  if (booking.seekerId !== raisedBy && booking.spot.hostId !== raisedBy) {
    throw forbidden('Only booking participants can raise a dispute');
  }

  const dispute = await prisma.$transaction(async (tx) => {
    const created = await tx.dispute.create({
      data: {
        bookingId,
        raisedBy,
        reason,
        description,
        evidence: stringifyJsonSafe(evidence, '[]'),
        status: DISPUTE_STATUS.OPEN,
      },
    });

    // Place booking payout on hold (PRD Section 4.6)
    await tx.booking.update({
      where: { id: bookingId },
      data: { status: BOOKING_STATUS.DISPUTED },
    });

    return created;
  });

  await logAudit({
    actorId: raisedBy,
    action: 'DISPUTE_OPENED',
    entity: 'Dispute',
    entityId: dispute.id,
    metadata: { bookingId, reason },
    ipAddress,
  });

  const otherPartyId = booking.seekerId === raisedBy ? booking.spot.hostId : booking.seekerId;
  await sendNotification({
    userId: otherPartyId,
    type: 'DISPUTE_OPENED',
    title: 'Issue reported on booking',
    body: `A dispute (${reason}) was raised on your booking. Payout is held pending 24-hr review.`,
    payload: { disputeId: dispute.id, bookingId },
  });

  await notifyAdmins({
    type: 'DISPUTE_OPENED',
    title: `New dispute: ${reason}`,
    body: description,
    payload: { disputeId: dispute.id, bookingId },
  });

  return formatDispute(dispute);
};

const listMyDisputes = async (userId) => {
  const disputes = await prisma.dispute.findMany({
    where: { raisedBy: userId },
    orderBy: { createdAt: 'desc' },
  });
  return disputes.map(formatDispute);
};

module.exports = {
  createDispute,
  listMyDisputes,
  formatDispute,
};
