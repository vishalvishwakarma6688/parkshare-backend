const { env } = require('../config/env');
const { BOOKING_TYPE } = require('../constants/status');
const { diffInHours, diffInDays } = require('../utils/date');
const { roundMoney } = require('../utils/json');
const { badRequest } = require('../utils/apiError');

/**
 * Computes full price breakdown for a booking based on PRD Section 6.
 * Accepts optional runtimeConfig loaded from PlatformConfig DB table.
 */
const calculateBookingPrice = ({
  pricing,
  bookingType = BOOKING_TYPE.HOURLY,
  startTime,
  endTime,
  runtimeConfig = null,
}) => {
  if (!pricing) {
    throw badRequest('Pricing is not configured for this parking spot');
  }

  const commissionPercent = runtimeConfig?.commissionPercent ?? env.PLATFORM_COMMISSION_PERCENT;
  const serviceFeeInr = runtimeConfig?.serviceFeeInr ?? env.SEEKER_SERVICE_FEE_INR;
  const gstPercent = runtimeConfig?.gstPercent ?? env.GST_PERCENT;

  const hours = diffInHours(startTime, endTime);
  const days = diffInDays(startTime, endTime);

  if (hours <= 0) {
    throw badRequest('End time must be after start time');
  }

  let baseAmount = 0;
  let depositAmount = 0;

  if (bookingType === BOOKING_TYPE.MONTHLY) {
    if (!pricing.monthly) throw badRequest('Monthly pricing is not available for this spot');
    const months = Math.max(1, Math.ceil(days / 30));
    baseAmount = pricing.monthly * months;
    depositAmount = pricing.deposit || 0;
  } else if (bookingType === BOOKING_TYPE.DAILY) {
    if (!pricing.daily) throw badRequest('Daily pricing is not available for this spot');
    const billableDays = Math.max(1, Math.ceil(days));
    baseAmount = pricing.daily * billableDays;
  } else {
    if (!pricing.hourly) throw badRequest('Hourly pricing is not available for this spot');
    const billableHours = Math.max(1, Math.ceil(hours));
    baseAmount = pricing.hourly * billableHours;
  }

  baseAmount = roundMoney(baseAmount);
  const serviceFee = roundMoney(serviceFeeInr);
  const commission = roundMoney((baseAmount * commissionPercent) / 100);
  // GST applies on platform service fee + commission (marketplace model, Section 12)
  const gstAmount = roundMoney(((serviceFee + commission) * gstPercent) / 100);
  const totalAmount = roundMoney(baseAmount + serviceFee + gstAmount + depositAmount);
  const hostPayout = roundMoney(baseAmount - commission);

  return {
    baseAmount,
    serviceFee,
    gstAmount,
    depositAmount,
    commission,
    totalAmount,
    hostPayout,
    commissionPercent,
    gstPercent,
  };
};

/**
 * Calculates overstay charge at configured multiplier (default 1.5x hourly rate).
 */
const calculateOverstayCharge = ({ hourlyRate, overstayMinutes, multiplier = null }) => {
  if (!hourlyRate || overstayMinutes <= 0) return 0;
  const activeMultiplier = multiplier ?? env.OVERSTAY_MULTIPLIER;
  const billableHours = Math.ceil(overstayMinutes / 60);
  return roundMoney(billableHours * hourlyRate * activeMultiplier);
};

module.exports = {
  calculateBookingPrice,
  calculateOverstayCharge,
};
