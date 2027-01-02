const express = require('express');
const swaggerUi = require('swagger-ui-express');
const { z } = require('zod');
const { prisma } = require('../config');
const healthRoutes = require('../modules/health/health.routes');
const authRoutes = require('../modules/auth/auth.routes');
const userRoutes = require('../modules/users/user.routes');
const spotRoutes = require('../modules/spots/spot.routes');
const bookingRoutes = require('../modules/bookings/booking.routes');
const paymentRoutes = require('../modules/payments/payment.routes');
const notificationRoutes = require('../modules/notifications/notification.routes');
const uploadRoutes = require('../modules/uploads/upload.routes');
const passRoutes = require('../modules/passes/pass.routes');
const waitlistRoutes = require('../modules/waitlist/waitlist.routes');
const referralRoutes = require('../modules/referrals/referral.routes');
const couponRoutes = require('../modules/coupons/coupon.routes');
const pointsRoutes = require('../modules/points/points.routes');
const supportRoutes = require('../modules/support/support.routes');
const contentRoutes = require('../modules/content/content.routes');
const societyRoutes = require('../modules/societies/society.routes');
const corporateRoutes = require('../modules/corporate/corporate.routes');
const gateRoutes = require('../modules/gate/gate.routes');
const adminRoutes = require('../modules/admin/admin.routes');
const { authenticate, authorize, validate } = require('../middlewares');
const { ADMIN_ROLES } = require('../constants');
const disputeController = require('../modules/disputes/dispute.controller');
const reviewController = require('../modules/reviews/review.controller');
const { buildOpenApiSpec } = require('../docs/openapi');
const { asyncHandler, sendSuccess, getIo } = require('../utils');

const router = express.Router();
const openApiSpec = buildOpenApiSpec();

const flagReviewSchema = {
  params: z.object({ id: z.string().uuid() }),
  body: z.object({ reason: z.string().trim().max(300).optional() }).optional(),
};

// Interactive API documentation
router.get('/docs.json', (_req, res) => res.json(openApiSpec));
router.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec, { customSiteTitle: 'ParkShare API Docs' }));

// Lightweight runtime metrics endpoint (protected for admin/ops)
router.get(
  '/metrics',
  authenticate,
  authorize(...ADMIN_ROLES),
  asyncHandler(async (_req, res) => {
    const [users, spots, bookings, societies, passes] = await Promise.all([
      prisma.user.count(),
      prisma.spot.count(),
      prisma.booking.count(),
      prisma.society.count(),
      prisma.monthlyPass.count(),
    ]);
    const io = getIo();
    const memory = process.memoryUsage();
    return sendSuccess(
      res,
      {
        uptimeSeconds: Math.round(process.uptime()),
        memoryMb: {
          rss: Math.round(memory.rss / 1024 / 1024),
          heapUsed: Math.round(memory.heapUsed / 1024 / 1024),
        },
        websocketClients: io ? io.engine.clientsCount : 0,
        database: { users, spots, bookings, societies, passes },
        timestamp: new Date().toISOString(),
      },
      'Runtime metrics fetched'
    );
  })
);

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/me', userRoutes);
router.use('/spots', spotRoutes);
router.use('/bookings', bookingRoutes);
router.use('/', paymentRoutes); // Mounts /payments/*, /wallet, /payouts
router.use('/notifications', notificationRoutes);
router.use('/uploads', uploadRoutes);
router.use('/passes', passRoutes);
router.use('/waitlist', waitlistRoutes);
router.use('/referrals', referralRoutes);
router.use('/coupons', couponRoutes);
router.use('/points', pointsRoutes);
router.use('/support', supportRoutes);
router.use('/content', contentRoutes);
router.use('/societies', societyRoutes);
router.use('/corporate', corporateRoutes);
router.use('/gate', gateRoutes);
router.get('/disputes/mine', authenticate, disputeController.getMyDisputes);
router.post('/reviews/:id/flag', authenticate, validate(flagReviewSchema), reviewController.flagReview);
router.use('/admin', adminRoutes);

module.exports = router;
