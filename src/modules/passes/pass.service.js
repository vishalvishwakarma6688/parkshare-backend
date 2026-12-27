const { prisma } = require('../../config');
const { SPOT_STATUS, PASS_STATUS, BOOKING_TYPE, BOOKING_STATUS } = require('../../constants');
const {
  calculateBookingPrice,
  getRuntimePricingConfig,
  formatSpot,
  sendNotification,
  logAudit,
} = require('../../helpers');
const { generateShortCode, generateNumericOtp, addDays, badRequest, notFound, forbidden } = require('../../utils');

const formatPass = (pass) => ({
  ...pass,
  ...(pass.spot && { spot: formatSpot(pass.spot) }),
});

const createMonthlyPass = async (seekerId, { spotId, vehicleId, startDate, autoRenew = true }, ipAddress = null) => {
  const start = startDate ? new Date(startDate) : new Date();
  const end = addDays(start, 30);

  const result = await prisma.$transaction(async (tx) => {
    const spot = await tx.spot.findUnique({ where: { id: spotId }, include: { pricing: true } });
    if (!spot || spot.status !== SPOT_STATUS.ACTIVE) throw notFound('Active parking spot not found');
    if (spot.hostId === seekerId) throw badRequest('You cannot subscribe to your own spot');
    if (!spot.pricing?.monthly) throw badRequest('Monthly pass pricing is not enabled for this spot');

    const vehicle = await tx.vehicle.findUnique({ where: { id: vehicleId } });
    if (!vehicle || vehicle.userId !== seekerId) throw badRequest('Vehicle does not belong to your account');

    const runtimeConfig = await getRuntimePricingConfig();
    const price = calculateBookingPrice({
      pricing: spot.pricing,
      bookingType: BOOKING_TYPE.MONTHLY,
      startTime: start,
      endTime: end,
      runtimeConfig,
    });

    const pass = await tx.monthlyPass.create({
      data: {
        passCode: generateShortCode('PKM', 8),
        spotId,
        seekerId,
        vehicleId,
        monthlyAmount: price.totalAmount,
        depositAmount: price.depositAmount,
        autoRenew,
        status: PASS_STATUS.ACTIVE,
        currentStart: start,
        currentEnd: end,
        nextRenewalAt: autoRenew ? end : null,
      },
      include: { spot: { include: { pricing: true } }, vehicle: true },
    });

    const booking = await tx.booking.create({
      data: {
        bookingCode: generateShortCode('PKB', 8),
        spotId,
        seekerId,
        vehicleId,
        bookingType: BOOKING_TYPE.MONTHLY,
        startTime: start,
        endTime: end,
        status: BOOKING_STATUS.CONFIRMED,
        baseAmount: price.baseAmount,
        serviceFee: price.serviceFee,
        gstAmount: price.gstAmount,
        depositAmount: price.depositAmount,
        totalAmount: price.totalAmount,
        commission: price.commission,
        hostPayout: price.hostPayout,
        checkInOtp: generateNumericOtp(4),
      },
    });

    await sendNotification({
      userId: spot.hostId,
      type: 'MONTHLY_PASS_SUBSCRIBED',
      title: 'New monthly pass subscriber!',
      body: `Pass ${pass.passCode} started on "${spot.title}" (₹${price.hostPayout}/mo net).`,
      payload: { passId: pass.id, bookingId: booking.id },
      tx,
    });

    return { pass, booking };
  });

  await logAudit({
    actorId: seekerId,
    action: 'MONTHLY_PASS_CREATED',
    entity: 'MonthlyPass',
    entityId: result.pass.id,
    ipAddress,
  });

  return { pass: formatPass(result.pass), initialBooking: result.booking };
};

const listMyPasses = async (seekerId) => {
  const passes = await prisma.monthlyPass.findMany({
    where: { seekerId },
    include: { spot: { include: { pricing: true } }, vehicle: true },
    orderBy: { createdAt: 'desc' },
  });
  return passes.map(formatPass);
};

const getPassById = async (passId, userId) => {
  const pass = await prisma.monthlyPass.findUnique({
    where: { id: passId },
    include: { spot: { include: { pricing: true } }, vehicle: true },
  });
  if (!pass) throw notFound('Monthly pass not found');
  if (pass.seekerId !== userId && pass.spot.hostId !== userId) throw forbidden('Not authorized');
  return formatPass(pass);
};

const updatePass = async (passId, userId, payload) => {
  const pass = await prisma.monthlyPass.findUnique({ where: { id: passId } });
  if (!pass) throw notFound('Monthly pass not found');
  if (pass.seekerId !== userId) throw forbidden('Only the subscriber can modify this pass');
  if (pass.status === PASS_STATUS.CANCELLED) throw badRequest('Cancelled pass cannot be modified');

  const updated = await prisma.monthlyPass.update({
    where: { id: passId },
    data: {
      ...(payload.autoRenew !== undefined && {
        autoRenew: payload.autoRenew,
        nextRenewalAt: payload.autoRenew ? pass.currentEnd : null,
      }),
      ...(payload.status !== undefined && { status: payload.status }),
    },
    include: { spot: { include: { pricing: true } }, vehicle: true },
  });

  return formatPass(updated);
};

const cancelPass = async (passId, userId) => {
  const pass = await prisma.monthlyPass.findUnique({ where: { id: passId } });
  if (!pass) throw notFound('Monthly pass not found');
  if (pass.seekerId !== userId) throw forbidden('Only the subscriber can cancel this pass');

  const updated = await prisma.monthlyPass.update({
    where: { id: passId },
    data: {
      status: PASS_STATUS.CANCELLED,
      autoRenew: false,
      nextRenewalAt: null,
      cancelledAt: new Date(),
    },
  });

  return formatPass(updated);
};

module.exports = {
  createMonthlyPass,
  listMyPasses,
  getPassById,
  updatePass,
  cancelPass,
};
