const crypto = require('crypto');
const { prisma, env } = require('../../config');
const { PAYMENT_STATUS, PAYOUT_STATUS, BOOKING_STATUS } = require('../../constants');
const { maskUpi, getRuntimePricingConfig, sendNotification, logAudit } = require('../../helpers');
const { generateShortCode, safeCompare, roundMoney, notFound, forbidden, badRequest, unauthorized } = require('../../utils');

const createOrder = async (userId, { bookingId, gateway = 'MOCK', method = null }) => {
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) throw notFound('Booking not found');
  if (booking.seekerId !== userId) throw forbidden('Only the booking seeker can initiate payment');

  const orderId = generateShortCode('ORD', 10);

  return prisma.payment.create({
    data: {
      bookingId: booking.id,
      gateway,
      orderId,
      amount: booking.totalAmount,
      currency: 'INR',
      status: PAYMENT_STATUS.CREATED,
      method,
      invoiceNo: generateShortCode('INV', 10),
    },
  });
};

const handleWebhook = async ({ orderId, gatewayRef, status, method = null }, signature = null, rawPayload = null) => {
  // Optional HMAC signature verification when PAYMENT_WEBHOOK_SECRET is configured
  if (env.PAYMENT_WEBHOOK_SECRET) {
    if (!signature) throw unauthorized('Missing webhook signature header', 'INVALID_WEBHOOK_SIGNATURE');
    const expected = crypto
      .createHmac('sha256', env.PAYMENT_WEBHOOK_SECRET)
      .update(JSON.stringify(rawPayload || { orderId, gatewayRef, status, method }))
      .digest('hex');
    if (!safeCompare(expected, signature)) {
      throw unauthorized('Invalid webhook signature', 'INVALID_WEBHOOK_SIGNATURE');
    }
  }

  const payment = await prisma.payment.findUnique({
    where: { orderId },
    include: { booking: true },
  });

  if (!payment) throw notFound('Payment order not found');

  const nextStatus = status === 'CAPTURED' ? PAYMENT_STATUS.HELD : PAYMENT_STATUS.FAILED;

  return prisma.$transaction(async (tx) => {
    const updatedPayment = await tx.payment.update({
      where: { id: payment.id },
      data: {
        gatewayRef,
        status: nextStatus,
        ...(method && { method }),
      },
    });

    if (status === 'CAPTURED' && payment.booking.status === BOOKING_STATUS.PENDING_PAYMENT) {
      await tx.booking.update({
        where: { id: payment.bookingId },
        data: { status: BOOKING_STATUS.CONFIRMED },
      });
    }

    return updatedPayment;
  });
};

const getWallet = async (userId) => {
  const wallet = await prisma.wallet.upsert({
    where: { userId },
    update: {},
    create: { userId, balance: 0, hold: 0, currency: 'INR' },
  });

  const payouts = await prisma.payout.findMany({
    where: { hostId: userId },
    orderBy: { requestedAt: 'desc' },
    take: 20,
  });

  return { wallet, payouts };
};

const requestPayout = async (hostId, { amount, mode = 'STANDARD', destination = null }, ipAddress = null) => {
  const requestedAmount = roundMoney(amount);
  const runtimeConfig = await getRuntimePricingConfig();
  const fee =
    mode === 'INSTANT'
      ? roundMoney((requestedAmount * runtimeConfig.instantPayoutFeePercent) / 100)
      : 0;
  const netAmount = roundMoney(requestedAmount - fee);

  const payout = await prisma.$transaction(async (tx) => {
    const wallet = await tx.wallet.findUnique({ where: { userId: hostId } });
    if (!wallet || wallet.balance < requestedAmount) {
      throw badRequest('Insufficient wallet balance for withdrawal', null, 'INSUFFICIENT_BALANCE');
    }

    await tx.wallet.update({
      where: { userId: hostId },
      data: { balance: { decrement: requestedAmount } },
    });

    return tx.payout.create({
      data: {
        hostId,
        amount: requestedAmount,
        fee,
        netAmount,
        mode,
        currency: 'INR',
        status: PAYOUT_STATUS.REQUESTED,
        destination: destination ? maskUpi(destination) : null,
      },
    });
  });

  await logAudit({
    actorId: hostId,
    action: 'PAYOUT_REQUESTED',
    entity: 'Payout',
    entityId: payout.id,
    metadata: { amount: requestedAmount, mode, fee, netAmount },
    ipAddress,
  });

  await sendNotification({
    userId: hostId,
    type: 'PAYOUT_REQUESTED',
    title: `${mode === 'INSTANT' ? 'Instant' : 'Standard (T+1)'} withdrawal requested`,
    body: `Payout ₹${requestedAmount} requested (fee: ₹${fee}, net: ₹${netAmount}).`,
    payload: { payoutId: payout.id, amount: requestedAmount, fee, netAmount, mode },
  });

  return payout;
};

module.exports = {
  createOrder,
  handleWebhook,
  getWallet,
  requestPayout,
};
