const { prisma } = require('../config/database');
const { env } = require('../config/env');
const { parseJsonSafe, stringifyJsonSafe } = require('../utils/json');

const DEFAULT_CONFIGS = {
  platform_commission_percent: {
    value: env.PLATFORM_COMMISSION_PERCENT,
    description: 'Percentage commission deducted from host booking earnings',
    isPublic: true,
  },
  seeker_service_fee_inr: {
    value: env.SEEKER_SERVICE_FEE_INR,
    description: 'Flat service fee charged per booking to seekers (INR)',
    isPublic: true,
  },
  gst_percent: {
    value: env.GST_PERCENT,
    description: 'GST percentage applied on platform service fee and commission',
    isPublic: true,
  },
  overstay_multiplier: {
    value: env.OVERSTAY_MULTIPLIER,
    description: 'Hourly multiplier charged for overstay duration',
    isPublic: true,
  },
  late_cancel_host_share_percent: {
    value: env.LATE_CANCEL_HOST_SHARE_PERCENT,
    description: 'Share given to host on <2hr seeker cancellations (%)',
    isPublic: true,
  },
  referral_reward_inr: {
    value: 200,
    description: 'Bonus credited to referrer when referred host spot goes live (INR)',
    isPublic: true,
  },
  ev_rate_per_kwh_inr: {
    value: 12,
    description: 'Default EV charging add-on rate per kWh (INR)',
    isPublic: true,
  },
  instant_payout_fee_percent: {
    value: 1.5,
    description: 'Fee percentage deducted on instant withdrawals (T+1 standard is free)',
    isPublic: true,
  },
  host_cancel_penalty_points: {
    value: 10,
    description: 'Ranking penalty points applied when a host cancels a booking',
    isPublic: false,
  },
  require_payment_before_confirm: {
    value: false,
    description: 'When true, new bookings start in PENDING_PAYMENT until webhook confirms payment',
    isPublic: false,
  },
  support_email: {
    value: 'support@parkshare.in',
    description: 'Primary customer support email address',
    isPublic: true,
  },
  support_phone: {
    value: '+91-1800-000-7275',
    description: '24x7 SOS / support helpline number',
    isPublic: true,
  },
};

const getConfigValue = async (key, fallback = null) => {
  const row = await prisma.platformConfig.findUnique({ where: { key } });
  if (row) return parseJsonSafe(row.value, fallback);
  if (DEFAULT_CONFIGS[key]) return DEFAULT_CONFIGS[key].value;
  return fallback;
};

const listConfigs = async ({ publicOnly = false } = {}) => {
  const rows = await prisma.platformConfig.findMany({
    where: publicOnly ? { isPublic: true } : {},
    orderBy: { key: 'asc' },
  });

  const merged = {};
  Object.entries(DEFAULT_CONFIGS).forEach(([key, def]) => {
    if (!publicOnly || def.isPublic) {
      merged[key] = { key, value: def.value, description: def.description, isPublic: def.isPublic };
    }
  });

  rows.forEach((row) => {
    merged[row.key] = {
      key: row.key,
      value: parseJsonSafe(row.value, row.value),
      description: row.description,
      isPublic: row.isPublic,
      updatedAt: row.updatedAt,
    };
  });

  return Object.values(merged);
};

const setConfigValue = async ({ key, value, description = null, isPublic = true, updatedBy = null }) => {
  const row = await prisma.platformConfig.upsert({
    where: { key },
    update: {
      value: stringifyJsonSafe(value, String(value)),
      ...(description !== null && { description }),
      isPublic,
      updatedBy,
    },
    create: {
      key,
      value: stringifyJsonSafe(value, String(value)),
      description: description || DEFAULT_CONFIGS[key]?.description || null,
      isPublic,
      updatedBy,
    },
  });

  return {
    key: row.key,
    value: parseJsonSafe(row.value, value),
    description: row.description,
    isPublic: row.isPublic,
    updatedAt: row.updatedAt,
  };
};

const getRuntimePricingConfig = async () => {
  const [
    commissionPercent,
    serviceFeeInr,
    gstPercent,
    overstayMultiplier,
    lateCancelHostSharePercent,
    evRatePerKwh,
    instantPayoutFeePercent,
    hostCancelPenaltyPoints,
    requirePaymentBeforeConfirm,
  ] = await Promise.all([
    getConfigValue('platform_commission_percent', env.PLATFORM_COMMISSION_PERCENT),
    getConfigValue('seeker_service_fee_inr', env.SEEKER_SERVICE_FEE_INR),
    getConfigValue('gst_percent', env.GST_PERCENT),
    getConfigValue('overstay_multiplier', env.OVERSTAY_MULTIPLIER),
    getConfigValue('late_cancel_host_share_percent', env.LATE_CANCEL_HOST_SHARE_PERCENT),
    getConfigValue('ev_rate_per_kwh_inr', 12),
    getConfigValue('instant_payout_fee_percent', 1.5),
    getConfigValue('host_cancel_penalty_points', 10),
    getConfigValue('require_payment_before_confirm', false),
  ]);

  return {
    commissionPercent: Number(commissionPercent),
    serviceFeeInr: Number(serviceFeeInr),
    gstPercent: Number(gstPercent),
    overstayMultiplier: Number(overstayMultiplier),
    lateCancelHostSharePercent: Number(lateCancelHostSharePercent),
    evRatePerKwh: Number(evRatePerKwh),
    instantPayoutFeePercent: Number(instantPayoutFeePercent),
    hostCancelPenaltyPoints: Number(hostCancelPenaltyPoints),
    requirePaymentBeforeConfirm: Boolean(requirePaymentBeforeConfirm),
  };
};

module.exports = {
  DEFAULT_CONFIGS,
  getConfigValue,
  getRuntimePricingConfig,
  listConfigs,
  setConfigValue,
};
