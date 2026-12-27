const { env } = require('../config/env');
const { diffInHours } = require('../utils/date');
const { roundMoney } = require('../utils/json');

/**
 * Calculates cancellation refund & host share per PRD Section 4.5.
 */
const calculateRefund = ({
  cancelledBy,
  bookingStartTime,
  baseAmount,
  totalAmount,
  depositAmount = 0,
  lateCancelHostSharePercent = null,
}) => {
  const hostSharePct = lateCancelHostSharePercent ?? env.LATE_CANCEL_HOST_SHARE_PERCENT;
  const refundableBase = roundMoney(totalAmount - depositAmount);

  if (cancelledBy === 'HOST' || cancelledBy === 'SYSTEM') {
    return {
      refundPercent: 100,
      refundAmount: roundMoney(totalAmount),
      hostShare: 0,
      penaltyApplied: cancelledBy === 'HOST',
    };
  }

  const hoursUntilStart = diffInHours(new Date(), bookingStartTime);

  if (hoursUntilStart > 24) {
    return {
      refundPercent: 100,
      refundAmount: roundMoney(totalAmount),
      hostShare: 0,
      penaltyApplied: false,
    };
  }

  if (hoursUntilStart >= 2) {
    const partialBaseRefund = roundMoney(refundableBase * 0.5);
    const refundAmount = roundMoney(partialBaseRefund + depositAmount);
    const hostShare = roundMoney(baseAmount * 0.25);
    return {
      refundPercent: 50,
      refundAmount,
      hostShare,
      penaltyApplied: false,
    };
  }

  return {
    refundPercent: 0,
    refundAmount: roundMoney(depositAmount),
    hostShare: roundMoney((baseAmount * hostSharePct) / 100),
    penaltyApplied: false,
  };
};

module.exports = { calculateRefund };
