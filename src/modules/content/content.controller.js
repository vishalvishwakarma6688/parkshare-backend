const { prisma } = require('../../config');
const { listConfigs, getRuntimePricingConfig } = require('../../helpers');
const { asyncHandler, sendSuccess } = require('../../utils');

const getPublicConfig = asyncHandler(async (_req, res) => {
  const configs = await listConfigs({ publicOnly: true });
  return sendSuccess(res, configs, 'Public platform configuration fetched');
});

const getFaqs = asyncHandler(async (_req, res) => {
  const faqs = await prisma.faqItem.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  });
  return sendSuccess(res, faqs, 'FAQs fetched');
});

const getPolicies = asyncHandler(async (_req, res) => {
  const runtime = await getRuntimePricingConfig();
  const policies = {
    cancellation: {
      seekerGt24Hours: '100% refund',
      seeker2To24Hours: '50% refund',
      seekerLt2Hours: `0% refund on booking amount (deposit refunded; host gets ${runtime.lateCancelHostSharePercent}% share)`,
      hostCancelAnytime: `100% refund to seeker + host penalty (${runtime.hostCancelPenaltyPoints} ranking pts)`,
      systemUnavailable: '100% refund + relocation support',
    },
    pricing: {
      platformCommissionPercent: runtime.commissionPercent,
      seekerServiceFeeInr: runtime.serviceFeeInr,
      gstPercent: runtime.gstPercent,
      overstayMultiplier: runtime.overstayMultiplier,
      evRatePerKwhInr: runtime.evRatePerKwh,
      instantPayoutFeePercent: runtime.instantPayoutFeePercent,
    },
    privacy: 'ParkShare complies with the Digital Personal Data Protection Act, 2023. Full Aadhaar numbers are never stored, and you can delete your account anytime from Profile settings in the app.',
    liability: 'ParkShare operates strictly as a marketplace connecting parking hosts and seekers.',
  };
  return sendSuccess(res, policies, 'Platform policies fetched');
});

module.exports = { getPublicConfig, getFaqs, getPolicies };
