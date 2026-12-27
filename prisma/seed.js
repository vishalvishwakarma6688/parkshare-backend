const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

/**
 * Seeds ONLY non-user system defaults (platform configuration and FAQs).
 * No dummy users, spots, vehicles, or tokens are created.
 */
const seed = async () => {
  console.log('Seeding ParkShare system defaults (no dummy users)...');

  const defaultConfigs = [
    { key: 'platform_commission_percent', value: '12', description: 'Host commission %', isPublic: true },
    { key: 'seeker_service_fee_inr', value: '10', description: 'Flat seeker service fee (INR)', isPublic: true },
    { key: 'gst_percent', value: '18', description: 'GST % on platform fees', isPublic: true },
    { key: 'overstay_multiplier', value: '1.5', description: 'Overstay hourly rate multiplier', isPublic: true },
    { key: 'late_cancel_host_share_percent', value: '50', description: 'Host share on <2hr cancel (%)', isPublic: true },
    { key: 'referral_reward_inr', value: '200', description: 'Host referral reward (INR)', isPublic: true },
    { key: 'ev_rate_per_kwh_inr', value: '12', description: 'EV charging rate per kWh (INR)', isPublic: true },
    { key: 'instant_payout_fee_percent', value: '1.5', description: 'Instant payout fee %', isPublic: true },
    { key: 'host_cancel_penalty_points', value: '10', description: 'Host cancel penalty points', isPublic: false },
    { key: 'require_payment_before_confirm', value: 'false', description: 'Gate booking confirm on payment', isPublic: false },
  ];

  for (const cfg of defaultConfigs) {
    await prisma.platformConfig.upsert({
      where: { key: cfg.key },
      update: {},
      create: cfg,
    });
  }

  const faqCount = await prisma.faqItem.count();
  if (faqCount === 0) {
    await prisma.faqItem.createMany({
      data: [
        {
          category: 'Host',
          question: 'How long does listing approval take?',
          answer: 'Listings are reviewed within 24 hours after submitting at least 3 photos and proof of ownership/allotment.',
          sortOrder: 1,
        },
        {
          category: 'Host',
          question: 'When do I receive payouts?',
          answer: 'Earnings move from escrow to your wallet when you confirm check-out (or auto-confirm after 30 minutes). Standard T+1 payout is free; instant payout carries a small fee.',
          sortOrder: 2,
        },
        {
          category: 'Seeker',
          question: 'What is the cancellation policy?',
          answer: '>24 hrs before: 100% refund. 2–24 hrs: 50% refund. <2 hrs: 0% refund on booking fee (deposit returned). Host cancels always refund 100%.',
          sortOrder: 3,
        },
        {
          category: 'Safety',
          question: 'How is my phone number protected?',
          answer: 'Phone numbers are masked across the platform. Hosts and seekers communicate via in-app chat.',
          sortOrder: 4,
        },
      ],
    });
  }

  console.log('System defaults seeded successfully (platform configs & FAQs only).');
};

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
