const express = require('express');
const { z } = require('zod');
const { prisma } = require('../../config');
const { BOOKING_STATUS } = require('../../constants');
const { validate } = require('../../middlewares');
const { sendNotification, logAudit } = require('../../helpers');
const { asyncHandler, sendSuccess, emitToUser, notFound, unauthorized, logger } = require('../../utils');

const router = express.Router();

/**
 * Validates x-gate-api-key header against registered Society.gateApiKey.
 */
const authenticateGate = asyncHandler(async (req, _res, next) => {
  const apiKey = req.headers['x-gate-api-key'];
  if (!apiKey || typeof apiKey !== 'string') {
    throw unauthorized('Missing x-gate-api-key header', 'GATE_AUTH_REQUIRED');
  }

  const society = await prisma.society.findUnique({
    where: { gateApiKey: apiKey.trim() },
    select: { id: true, name: true, isPartnerApproved: true },
  });

  if (!society || !society.isPartnerApproved) {
    throw unauthorized('Invalid or inactive gate API key', 'INVALID_GATE_KEY');
  }

  req.society = society;
  next();
});

const anprSchema = {
  body: z.object({
    plateNo: z.string().trim().min(4).max(20),
    direction: z.enum(['ENTRY', 'EXIT']),
    gateId: z.string().trim().max(80).default('MAIN_GATE'),
    snapshotUrl: z.string().trim().url().optional(),
  }),
};

const barrierSchema = {
  body: z.object({
    gateId: z.string().trim().min(2).max(80),
    action: z.enum(['OPEN', 'CLOSE']),
    bookingCode: z.string().trim().optional(),
  }),
};

router.use(authenticateGate);

/**
 * ANPR license plate webhook receiver (Phase 3 mock-ready hardware endpoint).
 */
router.post(
  '/anpr-event',
  validate(anprSchema),
  asyncHandler(async (req, res) => {
    const normalizedPlate = req.body.plateNo.toUpperCase().replace(/\s+/g, '');
    const vehicle = await prisma.vehicle.findUnique({ where: { plateNo: normalizedPlate } });
    if (!vehicle) throw notFound(`No registered vehicle found for plate ${normalizedPlate}`);

    const targetStatus = req.body.direction === 'ENTRY' ? BOOKING_STATUS.CONFIRMED : BOOKING_STATUS.CHECKED_IN;
    const booking = await prisma.booking.findFirst({
      where: {
        vehicleId: vehicle.id,
        status: targetStatus,
        spot: { societyId: req.society.id },
      },
      include: { spot: { select: { hostId: true } } },
      orderBy: { startTime: 'asc' },
    });

    if (!booking) {
      return sendSuccess(
        res,
        { gateAction: 'DENY', reason: 'NO_ACTIVE_BOOKING', plateNo: normalizedPlate, society: req.society.name },
        'No matching active booking for this society'
      );
    }

    const nextStatus = req.body.direction === 'ENTRY' ? BOOKING_STATUS.CHECKED_IN : BOOKING_STATUS.CHECKED_OUT;
    await prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: nextStatus,
        ...(req.body.direction === 'ENTRY'
          ? { checkInAt: new Date(), checkInPhoto: req.body.snapshotUrl || null }
          : { checkOutAt: new Date(), checkOutPhoto: req.body.snapshotUrl || null }),
      },
    });

    emitToUser(booking.seekerId, 'booking:status_updated', { bookingId: booking.id, status: nextStatus, source: 'ANPR' });
    emitToUser(booking.spot.hostId, 'booking:status_updated', { bookingId: booking.id, status: nextStatus, source: 'ANPR' });

    await sendNotification({
      userId: booking.spot.hostId,
      type: 'ANPR_GATE_EVENT',
      title: `Gate ${req.body.direction}: ${normalizedPlate}`,
      body: `Vehicle auto-${req.body.direction === 'ENTRY' ? 'checked in' : 'checked out'} at ${req.society.name} (${req.body.gateId}).`,
      payload: { bookingId: booking.id, plateNo: normalizedPlate, direction: req.body.direction },
    });

    await logAudit({
      action: `ANPR_${req.body.direction}`,
      entity: 'Booking',
      entityId: booking.id,
      metadata: { plateNo: normalizedPlate, gateId: req.body.gateId, societyId: req.society.id },
    });

    return sendSuccess(
      res,
      { gateAction: 'ALLOW_OPEN', bookingCode: booking.bookingCode, nextStatus, plateNo: normalizedPlate, society: req.society.name },
      'ANPR event processed'
    );
  })
);

/**
 * IoT / smart barrier mock command endpoint (Phase 3).
 */
router.post(
  '/barrier-command',
  validate(barrierSchema),
  asyncHandler(async (req, res) => {
    logger.info(
      `IoT barrier command (mock): society=${req.society.name} gate=${req.body.gateId} action=${req.body.action} booking=${req.body.bookingCode || '-'}`
    );
    return sendSuccess(
      res,
      {
        society: req.society.name,
        gateId: req.body.gateId,
        action: req.body.action,
        status: 'EXECUTED_MOCK',
        timestamp: new Date().toISOString(),
      },
      `Barrier ${req.body.action} command dispatched`
    );
  })
);

module.exports = router;
