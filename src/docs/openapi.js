const { env } = require('../config/env');

const jsonBody = (properties, required = []) => ({
  required: true,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        ...(required.length > 0 && { required }),
        properties,
      },
    },
  },
});

const buildOpenApiSpec = () => ({
  openapi: '3.0.3',
  info: {
    title: env.APP_NAME,
    version: '1.0.0',
    description:
      'ParkShare REST API — Two-sided residential parking marketplace backend (Node.js, Express, SQLite, Prisma, Socket.IO, Winston). Aligned with ParkShare_Product_Document.md.',
  },
  servers: [
    {
      url: `http://localhost:${env.PORT}${env.API_PREFIX}`,
      description: `${env.NODE_ENV} server`,
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
      gateApiKey: {
        type: 'apiKey',
        in: 'header',
        name: 'x-gate-api-key',
      },
    },
  },
  tags: [
    { name: 'Health' },
    { name: 'Auth' },
    { name: 'Profile & KYC' },
    { name: 'Spots' },
    { name: 'Bookings' },
    { name: 'Monthly Passes' },
    { name: 'Waitlist' },
    { name: 'Referrals & Badges' },
    { name: 'Payments & Wallet' },
    { name: 'Notifications' },
    { name: 'Uploads' },
    { name: 'Support' },
    { name: 'Content & Config' },
    { name: 'Disputes' },
    { name: 'Societies (RWA)' },
    { name: 'Corporate B2B' },
    { name: 'Gate / IoT / ANPR' },
    { name: 'Admin' },
  ],
  paths: {
    '/health': {
      get: { tags: ['Health'], summary: 'Health & database connectivity check', responses: { 200: { description: 'Healthy' } } },
    },
    '/metrics': {
      get: { tags: ['Admin'], summary: 'Runtime metrics (memory, uptime, WS clients, DB counts)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Metrics' } } },
    },
    '/auth/send-otp': {
      post: {
        tags: ['Auth'],
        summary: 'Send login OTP (max 5/hr per phone, returns devOtp in non-prod)',
        requestBody: jsonBody(
          {
            phone: { type: 'string', example: '+919876543210' },
            purpose: { type: 'string', enum: ['LOGIN', 'RECOVERY', 'PHONE_CHANGE'], default: 'LOGIN' },
          },
          ['phone']
        ),
        responses: { 200: { description: 'OTP sent' }, 429: { description: 'Rate limited / locked' } },
      },
    },
    '/auth/verify-otp': {
      post: {
        tags: ['Auth'],
        summary: 'Verify OTP and receive dynamic JWT access + rotating refresh tokens',
        requestBody: jsonBody(
          {
            phone: { type: 'string', example: '+919876543210' },
            otp: { type: 'string', example: '123456' },
            role: { type: 'string', enum: ['SEEKER', 'HOST', 'BOTH'] },
            name: { type: 'string', example: 'Rahul Verma' },
            deviceId: { type: 'string', example: 'android-device-01' },
            platform: { type: 'string', enum: ['android', 'ios', 'web'] },
            fcmToken: { type: 'string' },
          },
          ['phone', 'otp']
        ),
        responses: { 200: { description: 'Authenticated' } },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate refresh token and issue new access token',
        requestBody: jsonBody(
          {
            refreshToken: { type: 'string' },
            deviceId: { type: 'string' },
          },
          ['refreshToken']
        ),
        responses: { 200: { description: 'Rotated' } },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Revoke current or all refresh tokens',
        requestBody: jsonBody({
          refreshToken: { type: 'string' },
          allDevices: { type: 'boolean', default: false },
        }),
        responses: { 200: { description: 'Logged out' } },
      },
    },
    '/auth/change-phone': {
      post: {
        tags: ['Auth'],
        summary: 'Change registered mobile number after verifying OTP',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody(
          {
            newPhone: { type: 'string', example: '+919999988888' },
            otp: { type: 'string', example: '123456' },
          },
          ['newPhone', 'otp']
        ),
        responses: { 200: { description: 'Phone updated' } },
      },
    },
    '/me': {
      get: { tags: ['Profile & KYC'], summary: 'Get authenticated profile', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Profile' } } },
      put: {
        tags: ['Profile & KYC'],
        summary: 'Update profile & encrypted payout details',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({
          name: { type: 'string' },
          email: { type: 'string', format: 'email' },
          photoUrl: { type: 'string', format: 'uri' },
          role: { type: 'string', enum: ['SEEKER', 'HOST', 'BOTH'] },
          language: { type: 'string', enum: ['en', 'hi'] },
          payoutUpi: { type: 'string', example: 'name@upi' },
          payoutBank: { type: 'string' },
        }),
        responses: { 200: { description: 'Updated' } },
      },
      delete: { tags: ['Profile & KYC'], summary: 'Delete & anonymize account (DPDP Act 2023)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Deleted' } } },
    },
    '/me/vehicles': {
      get: { tags: ['Profile & KYC'], summary: 'List user vehicles', security: [{ bearerAuth: [] }], responses: { 200: { description: 'List' } } },
      post: {
        tags: ['Profile & KYC'],
        summary: 'Register vehicle',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody(
          {
            plateNo: { type: 'string', example: 'UP16AB1234' },
            type: { type: 'string', enum: ['TWO_WHEELER', 'HATCHBACK', 'SEDAN', 'SUV'] },
            makeModel: { type: 'string', example: 'Hyundai Verna' },
            color: { type: 'string', example: 'White' },
            rcDocUrl: { type: 'string', format: 'uri' },
          },
          ['plateNo', 'type']
        ),
        responses: { 201: { description: 'Created' } },
      },
    },
    '/me/vehicles/{id}': {
      delete: { tags: ['Profile & KYC'], summary: 'Delete vehicle', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Deleted' } } },
    },
    '/me/kyc': {
      get: { tags: ['Profile & KYC'], summary: 'List KYC records (masked)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'List' } } },
      post: {
        tags: ['Profile & KYC'],
        summary: 'Submit KYC (Aadhaar tokenized/masked)',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody(
          {
            type: { type: 'string', enum: ['AADHAAR', 'PAN', 'DRIVING_LICENCE', 'SELFIE', 'OWNERSHIP_PROOF', 'BANK_PENNY_DROP'] },
            referenceNumber: { type: 'string', example: '123456789012' },
            documentUrl: { type: 'string', format: 'uri' },
          },
          ['type', 'referenceNumber']
        ),
        responses: { 201: { description: 'Submitted' } },
      },
    },
    '/me/devices': {
      get: { tags: ['Profile & KYC'], summary: 'List bound devices', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Devices' } } },
    },
    '/me/blocks': {
      get: { tags: ['Profile & KYC'], summary: 'List blocked users', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Blocks' } } },
      post: {
        tags: ['Profile & KYC'],
        summary: 'Block/blacklist a user',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody(
          {
            blockedId: { type: 'string', format: 'uuid' },
            reason: { type: 'string' },
          },
          ['blockedId']
        ),
        responses: { 201: { description: 'Blocked' } },
      },
    },
    '/spots/search': {
      get: {
        tags: ['Spots'],
        summary: 'Search nearby parking spots (lat, lng, radius, time window, filters)',
        parameters: [
          { name: 'lat', in: 'query', required: true, schema: { type: 'number', example: 28.6279 } },
          { name: 'lng', in: 'query', required: true, schema: { type: 'number', example: 77.3649 } },
          { name: 'radius', in: 'query', schema: { type: 'number', default: 5 } },
          { name: 'from', in: 'query', schema: { type: 'string', format: 'date-time' } },
          { name: 'to', in: 'query', schema: { type: 'string', format: 'date-time' } },
          { name: 'type', in: 'query', schema: { type: 'string', enum: ['COVERED', 'OPEN', 'BASEMENT'] } },
          { name: 'vehicleSize', in: 'query', schema: { type: 'string', enum: ['TWO_WHEELER', 'HATCHBACK', 'SEDAN', 'SUV'] } },
          { name: 'hasEv', in: 'query', schema: { type: 'string', enum: ['true', 'false'] } },
          { name: 'maxHourlyPrice', in: 'query', schema: { type: 'number' } },
        ],
        responses: { 200: { description: 'Nearby spots sorted by distance' } },
      },
    },
    '/spots/suggested-price': {
      get: { tags: ['Spots'], summary: 'Get suggested hourly/daily/monthly price range + demand insights', responses: { 200: { description: 'Price suggestion' } } },
    },
    '/spots/heatmap': {
      get: { tags: ['Spots'], summary: 'Demand heatmap geo-grid aggregation (lat, lng, radius, gridSizeKm)', responses: { 200: { description: 'Heatmap' } } },
    },
    '/spots/host/mine': {
      get: { tags: ['Spots'], summary: 'List host listings', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Listings' } } },
    },
    '/spots/host/dashboard': {
      get: { tags: ['Spots'], summary: 'Host earnings & bookings dashboard', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Dashboard' } } },
    },
    '/spots/host/analytics': {
      get: { tags: ['Spots'], summary: 'Per-spot host analytics & badges', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Analytics' } } },
    },
    '/spots': {
      post: {
        tags: ['Spots'],
        summary: 'Create spot listing (min 3 photos, declaration, geo-check, duplicate check)',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody(
          {
            title: { type: 'string', example: 'Covered Basement Spot near Sector 62 Metro' },
            description: { type: 'string' },
            societyName: { type: 'string' },
            tower: { type: 'string' },
            spotNumber: { type: 'string' },
            address: { type: 'string' },
            city: { type: 'string', default: 'Noida' },
            pincode: { type: 'string', example: '201309' },
            lat: { type: 'number', example: 28.6279 },
            lng: { type: 'number', example: 77.3649 },
            type: { type: 'string', enum: ['COVERED', 'OPEN', 'BASEMENT'] },
            vehicleSize: { type: 'string', enum: ['TWO_WHEELER', 'HATCHBACK', 'SEDAN', 'SUV'] },
            hasEv: { type: 'boolean', default: false },
            instantBook: { type: 'boolean', default: false },
            photos: { type: 'array', items: { type: 'string', format: 'uri' } },
            rules: { type: 'array', items: { type: 'string' } },
            ownershipProofUrl: { type: 'string', format: 'uri' },
            societyDeclaration: { type: 'boolean' },
            hostLat: { type: 'number' },
            hostLng: { type: 'number' },
            submitAsDraft: { type: 'boolean', default: false },
            pricing: {
              type: 'object',
              properties: {
                hourly: { type: 'number', example: 30 },
                daily: { type: 'number', example: 120 },
                monthly: { type: 'number', example: 2500 },
                deposit: { type: 'number', example: 1000 },
              },
            },
          },
          ['title', 'address', 'lat', 'lng', 'type', 'vehicleSize']
        ),
        responses: { 201: { description: 'Created' } },
      },
    },
    '/spots/{id}': {
      get: { tags: ['Spots'], summary: 'Get spot details', responses: { 200: { description: 'Details' } } },
      put: {
        tags: ['Spots'],
        summary: 'Update spot listing (re-checks min 3 photos & declaration when promoting DRAFT)',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({
          title: { type: 'string' },
          status: { type: 'string', enum: ['DRAFT', 'PAUSED', 'PENDING_APPROVAL'] },
          photos: { type: 'array', items: { type: 'string', format: 'uri' } },
          societyDeclaration: { type: 'boolean' },
          pricing: {
            type: 'object',
            properties: {
              hourly: { type: 'number' },
              daily: { type: 'number' },
              monthly: { type: 'number' },
              deposit: { type: 'number' },
            },
          },
        }),
        responses: { 200: { description: 'Updated' } },
      },
    },
    '/spots/{id}/calendar': {
      get: { tags: ['Spots'], summary: 'Host calendar (availability, blackouts, bookings)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Calendar' } } },
    },
    '/spots/{id}/reviews': {
      get: { tags: ['Spots'], summary: 'Public reviews for a spot', responses: { 200: { description: 'Reviews' } } },
    },
    '/spots/{id}/availability': {
      put: {
        tags: ['Spots'],
        summary: 'Replace weekly availability slots',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody(
          {
            slots: {
              type: 'array',
              items: {
                type: 'object',
                required: ['dayOfWeek', 'startTime', 'endTime'],
                properties: {
                  dayOfWeek: { type: 'integer', minimum: 0, maximum: 6 },
                  startTime: { type: 'string', example: '09:00' },
                  endTime: { type: 'string', example: '19:00' },
                  isActive: { type: 'boolean', default: true },
                },
              },
            },
          },
          ['slots']
        ),
        responses: { 200: { description: 'Updated' } },
      },
    },
    '/spots/{id}/blackouts': {
      post: {
        tags: ['Spots'],
        summary: 'Add one-off blackout window',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody(
          {
            startDatetime: { type: 'string', format: 'date-time' },
            endDatetime: { type: 'string', format: 'date-time' },
            reason: { type: 'string' },
          },
          ['startDatetime', 'endDatetime']
        ),
        responses: { 201: { description: 'Created' } },
      },
    },
    '/bookings/quote': {
      post: {
        tags: ['Bookings'],
        summary: 'Get exact price breakup before booking (reads live PlatformConfig)',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody(
          {
            spotId: { type: 'string', format: 'uuid' },
            bookingType: { type: 'string', enum: ['HOURLY', 'DAILY', 'MONTHLY'], default: 'HOURLY' },
            startTime: { type: 'string', format: 'date-time' },
            endTime: { type: 'string', format: 'date-time' },
          },
          ['spotId', 'startTime', 'endTime']
        ),
        responses: { 200: { description: 'Quote' } },
      },
    },
    '/bookings/verify-qr': {
      post: {
        tags: ['Bookings'],
        summary: 'RWA / guard verification of check-in QR payload',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ qrPayload: { type: 'string' } }, ['qrPayload']),
        responses: { 200: { description: 'QR verified' } },
      },
    },
    '/bookings': {
      post: {
        tags: ['Bookings'],
        summary: 'Create booking (double-booking safe transaction)',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody(
          {
            spotId: { type: 'string', format: 'uuid' },
            vehicleId: { type: 'string', format: 'uuid' },
            bookingType: { type: 'string', enum: ['HOURLY', 'DAILY', 'MONTHLY'], default: 'HOURLY' },
            startTime: { type: 'string', format: 'date-time' },
            endTime: { type: 'string', format: 'date-time' },
          },
          ['spotId', 'vehicleId', 'startTime', 'endTime']
        ),
        responses: { 201: { description: 'Created' } },
      },
      get: { tags: ['Bookings'], summary: 'List bookings (?as=seeker|host)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'List' } } },
    },
    '/bookings/{id}': {
      get: { tags: ['Bookings'], summary: 'Get booking details', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Details' } } },
    },
    '/bookings/{id}/accept': { post: { tags: ['Bookings'], summary: 'Host accepts booking request', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Accepted' } } } },
    '/bookings/{id}/decline': { post: { tags: ['Bookings'], summary: 'Host declines booking request', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Declined' } } } },
    '/bookings/{id}/cancel': {
      post: {
        tags: ['Bookings'],
        summary: 'Cancel booking with tiered refund policy',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ reason: { type: 'string' } }),
        responses: { 200: { description: 'Cancelled' } },
      },
    },
    '/bookings/{id}/check-in-pass': { get: { tags: ['Bookings'], summary: 'Get check-in OTP & QR payload', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Pass' } } } },
    '/bookings/{id}/check-in': {
      post: {
        tags: ['Bookings'],
        summary: 'Check in with OTP & photo',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ otp: { type: 'string' }, photoUrl: { type: 'string', format: 'uri' } }),
        responses: { 200: { description: 'Checked in' } },
      },
    },
    '/bookings/{id}/check-out': {
      post: {
        tags: ['Bookings'],
        summary: 'Check out (calculates configured overstay multiplier if late)',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ photoUrl: { type: 'string', format: 'uri' } }),
        responses: { 200: { description: 'Checked out' } },
      },
    },
    '/bookings/{id}/confirm-checkout': { post: { tags: ['Bookings'], summary: 'Host confirms check-out & releases escrow payout', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Completed' } } } },
    '/bookings/{id}/extend': {
      post: {
        tags: ['Bookings'],
        summary: 'Extend booking duration (recomputes base, commission, GST, hostPayout, total)',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ newEndTime: { type: 'string', format: 'date-time' } }, ['newEndTime']),
        responses: { 200: { description: 'Extended' } },
      },
    },
    '/bookings/{id}/sos': {
      post: {
        tags: ['Bookings'],
        summary: 'Trigger urgent SOS alert to support/admins',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ note: { type: 'string' }, lat: { type: 'number' }, lng: { type: 'number' } }),
        responses: { 200: { description: 'Alerted' } },
      },
    },
    '/bookings/{id}/invoice': { get: { tags: ['Bookings'], summary: 'Get GST Tax Invoice breakup (SAC 996743)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Invoice' } } } },
    '/bookings/{id}/ev-session': {
      post: {
        tags: ['Bookings'],
        summary: 'Record EV charging session (kWh * configured rate)',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ kwhConsumed: { type: 'number', example: 12.5 }, meterRef: { type: 'string' } }, ['kwhConsumed']),
        responses: { 201: { description: 'Recorded' } },
      },
    },
    '/bookings/{id}/insurance-claim': {
      post: {
        tags: ['Bookings'],
        summary: 'Submit vehicle damage/theft insurance claim for booking',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody(
          {
            incidentType: { type: 'string', enum: ['SCRATCH', 'DENT', 'THEFT', 'THIRD_PARTY_DAMAGE'] },
            description: { type: 'string' },
            evidence: { type: 'array', items: { type: 'string' } },
            claimAmount: { type: 'number' },
          },
          ['incidentType', 'description']
        ),
        responses: { 201: { description: 'Claim submitted' } },
      },
    },
    '/bookings/{id}/review': {
      post: {
        tags: ['Bookings'],
        summary: 'Submit two-way rating & review',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ rating: { type: 'integer', minimum: 1, maximum: 5 }, comment: { type: 'string' } }, ['rating']),
        responses: { 201: { description: 'Reviewed' } },
      },
    },
    '/bookings/{id}/messages': {
      get: { tags: ['Bookings'], summary: 'List masked booking chat messages', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Messages' } } },
      post: {
        tags: ['Bookings'],
        summary: 'Send booking chat message (also emits Socket.IO event)',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ body: { type: 'string' } }, ['body']),
        responses: { 201: { description: 'Sent' } },
      },
    },
    '/bookings/{id}/messages/unread': { get: { tags: ['Bookings'], summary: 'Unread chat message count', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Unread count' } } } },
    '/bookings/{id}/messages/read': { patch: { tags: ['Bookings'], summary: 'Mark booking chat messages read (emits read receipt)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Marked read' } } } },
    '/reviews/{id}/flag': {
      post: {
        tags: ['Bookings'],
        summary: 'Flag abusive review for moderation',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ reason: { type: 'string' } }),
        responses: { 200: { description: 'Flagged' } },
      },
    },
    '/passes': {
      post: {
        tags: ['Monthly Passes'],
        summary: 'Create recurring monthly pass subscription',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody(
          {
            spotId: { type: 'string', format: 'uuid' },
            vehicleId: { type: 'string', format: 'uuid' },
            startDate: { type: 'string', format: 'date-time' },
            autoRenew: { type: 'boolean', default: true },
          },
          ['spotId', 'vehicleId']
        ),
        responses: { 201: { description: 'Created' } },
      },
    },
    '/passes/mine': { get: { tags: ['Monthly Passes'], summary: 'List my monthly passes', security: [{ bearerAuth: [] }], responses: { 200: { description: 'List' } } } },
    '/passes/{id}': {
      get: { tags: ['Monthly Passes'], summary: 'Get monthly pass details', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Details' } } },
      patch: {
        tags: ['Monthly Passes'],
        summary: 'Pause/resume or toggle autoRenew',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ autoRenew: { type: 'boolean' }, status: { type: 'string', enum: ['ACTIVE', 'PAUSED'] } }),
        responses: { 200: { description: 'Updated' } },
      },
    },
    '/passes/{id}/cancel': { post: { tags: ['Monthly Passes'], summary: 'Cancel monthly pass', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Cancelled' } } } },
    '/waitlist': {
      post: {
        tags: ['Waitlist'],
        summary: 'Subscribe to free-spot alerts near lat/lng',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody(
          {
            label: { type: 'string' },
            lat: { type: 'number', example: 28.6279 },
            lng: { type: 'number', example: 77.3649 },
            radiusKm: { type: 'number', default: 3 },
            vehicleSize: { type: 'string', enum: ['TWO_WHEELER', 'HATCHBACK', 'SEDAN', 'SUV'] },
            hasEv: { type: 'boolean' },
            maxHourlyPrice: { type: 'number' },
          },
          ['lat', 'lng']
        ),
        responses: { 201: { description: 'Created' } },
      },
    },
    '/waitlist/mine': { get: { tags: ['Waitlist'], summary: 'List my waitlist alerts', security: [{ bearerAuth: [] }], responses: { 200: { description: 'List' } } } },
    '/waitlist/{id}': { delete: { tags: ['Waitlist'], summary: 'Delete waitlist alert', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Deleted' } } } },
    '/referrals/me': { get: { tags: ['Referrals & Badges'], summary: 'Get referral code, stats & history', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Referrals' } } } },
    '/referrals/apply': {
      post: {
        tags: ['Referrals & Badges'],
        summary: 'Apply a friend referral code',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ referralCode: { type: 'string', example: 'PKR-AB12CD' } }, ['referralCode']),
        responses: { 201: { description: 'Applied' } },
      },
    },
    '/referrals/badges/{hostId}': { get: { tags: ['Referrals & Badges'], summary: 'Get computed badges for a host', responses: { 200: { description: 'Badges' } } } },
    '/support/tickets': {
      post: {
        tags: ['Support'],
        summary: 'Create help/support ticket',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody(
          {
            category: { type: 'string', enum: ['ACCOUNT', 'PAYMENT', 'BOOKING', 'LISTING', 'SAFETY', 'OTHER'] },
            subject: { type: 'string' },
            message: { type: 'string' },
            priority: { type: 'string', enum: ['LOW', 'NORMAL', 'HIGH', 'URGENT'], default: 'NORMAL' },
          },
          ['subject', 'message']
        ),
        responses: { 201: { description: 'Created' } },
      },
    },
    '/support/tickets/mine': { get: { tags: ['Support'], summary: 'List my support tickets', security: [{ bearerAuth: [] }], responses: { 200: { description: 'List' } } } },
    '/support/tickets/{id}': { get: { tags: ['Support'], summary: 'Get support ticket details', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Ticket' } } } },
    '/content/config': { get: { tags: ['Content & Config'], summary: 'Public platform pricing/support configuration', responses: { 200: { description: 'Config' } } } },
    '/content/faq': { get: { tags: ['Content & Config'], summary: 'Help center FAQs (DB-backed)', responses: { 200: { description: 'FAQs' } } } },
    '/content/policies': { get: { tags: ['Content & Config'], summary: 'Cancellation, overstay, privacy & liability policies', responses: { 200: { description: 'Policies' } } } },
    '/societies': {
      get: { tags: ['Societies (RWA)'], summary: 'List registered partner societies', responses: { 200: { description: 'List' } } },
      post: {
        tags: ['Societies (RWA)'],
        summary: 'Register society for RWA dashboard (admin)',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody(
          {
            name: { type: 'string' },
            city: { type: 'string', default: 'Noida' },
            address: { type: 'string' },
            rwaContactName: { type: 'string' },
            rwaContactPhone: { type: 'string' },
            maxOutsideVehicles: { type: 'integer', default: 50 },
          },
          ['name', 'address']
        ),
        responses: { 201: { description: 'Created' } },
      },
    },
    '/societies/{id}': {
      patch: {
        tags: ['Societies (RWA)'],
        summary: 'Update outside-vehicle quota / approval',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ maxOutsideVehicles: { type: 'integer' }, isPartnerApproved: { type: 'boolean' } }),
        responses: { 200: { description: 'Updated' } },
      },
    },
    '/societies/{id}/dashboard': { get: { tags: ['Societies (RWA)'], summary: 'RWA live outside-vehicle quota dashboard', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Dashboard' } } } },
    '/corporate': {
      get: { tags: ['Corporate B2B'], summary: 'List corporate B2B accounts (admin)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'List' } } },
      post: {
        tags: ['Corporate B2B'],
        summary: 'Create corporate parking account (admin)',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody(
          {
            companyName: { type: 'string' },
            gstNumber: { type: 'string' },
            billingEmail: { type: 'string', format: 'email' },
            monthlySeats: { type: 'integer', default: 10 },
            monthlyRate: { type: 'number', default: 0 },
          },
          ['companyName', 'billingEmail']
        ),
        responses: { 201: { description: 'Created' } },
      },
    },
    '/corporate/{id}': { get: { tags: ['Corporate B2B'], summary: 'Corporate account details & members', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Details' } } } },
    '/corporate/{id}/members': {
      post: {
        tags: ['Corporate B2B'],
        summary: 'Add employee seat to corporate account',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody(
          {
            userId: { type: 'string', format: 'uuid' },
            employeeCode: { type: 'string' },
            role: { type: 'string', enum: ['MANAGER', 'EMPLOYEE'], default: 'EMPLOYEE' },
          },
          ['userId']
        ),
        responses: { 201: { description: 'Added' } },
      },
    },
    '/gate/anpr-event': {
      post: {
        tags: ['Gate / IoT / ANPR'],
        summary: 'ANPR license-plate ENTRY/EXIT webhook (requires x-gate-api-key)',
        security: [{ gateApiKey: [] }],
        requestBody: jsonBody(
          {
            plateNo: { type: 'string', example: 'UP16AB1234' },
            direction: { type: 'string', enum: ['ENTRY', 'EXIT'] },
            gateId: { type: 'string', default: 'MAIN_GATE' },
            snapshotUrl: { type: 'string', format: 'uri' },
          },
          ['plateNo', 'direction']
        ),
        responses: { 200: { description: 'Processed' }, 401: { description: 'Invalid gate API key' } },
      },
    },
    '/gate/barrier-command': {
      post: {
        tags: ['Gate / IoT / ANPR'],
        summary: 'IoT smart barrier mock OPEN/CLOSE command (requires x-gate-api-key)',
        security: [{ gateApiKey: [] }],
        requestBody: jsonBody(
          {
            gateId: { type: 'string', example: 'MAIN_GATE' },
            action: { type: 'string', enum: ['OPEN', 'CLOSE'] },
            bookingCode: { type: 'string' },
          },
          ['gateId', 'action']
        ),
        responses: { 200: { description: 'Executed' }, 401: { description: 'Invalid gate API key' } },
      },
    },
    '/bookings/{id}/dispute': {
      post: {
        tags: ['Disputes'],
        summary: 'Open dispute (places payout on hold)',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody(
          {
            reason: { type: 'string', enum: ['SPOT_OCCUPIED', 'VEHICLE_BLOCKED', 'DAMAGE', 'OVERSTAY', 'RUDE_BEHAVIOUR', 'OTHER'] },
            description: { type: 'string' },
            evidence: { type: 'array', items: { type: 'string', format: 'uri' } },
          },
          ['reason', 'description']
        ),
        responses: { 201: { description: 'Opened' } },
      },
    },
    '/disputes/mine': { get: { tags: ['Disputes'], summary: 'List my disputes', security: [{ bearerAuth: [] }], responses: { 200: { description: 'List' } } } },
    '/payments/create-order': {
      post: {
        tags: ['Payments & Wallet'],
        summary: 'Create payment order',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody(
          {
            bookingId: { type: 'string', format: 'uuid' },
            gateway: { type: 'string', enum: ['RAZORPAY', 'CASHFREE', 'MOCK'], default: 'MOCK' },
            method: { type: 'string', enum: ['UPI', 'CARD', 'NETBANKING', 'WALLET'] },
          },
          ['bookingId']
        ),
        responses: { 201: { description: 'Order created' } },
      },
    },
    '/payments/webhook': {
      post: {
        tags: ['Payments & Wallet'],
        summary: 'Payment gateway webhook (optional HMAC signature)',
        requestBody: jsonBody(
          {
            orderId: { type: 'string' },
            gatewayRef: { type: 'string' },
            status: { type: 'string', enum: ['CAPTURED', 'FAILED'] },
            method: { type: 'string', enum: ['UPI', 'CARD', 'NETBANKING', 'WALLET'] },
          },
          ['orderId', 'gatewayRef', 'status']
        ),
        responses: { 200: { description: 'Processed' } },
      },
    },
    '/wallet': { get: { tags: ['Payments & Wallet'], summary: 'Get wallet balance & payout history', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Wallet' } } } },
    '/payouts': {
      post: {
        tags: ['Payments & Wallet'],
        summary: 'Request host withdrawal to bank/UPI (STANDARD T+1 free or INSTANT with fee)',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody(
          {
            amount: { type: 'number', example: 500 },
            mode: { type: 'string', enum: ['STANDARD', 'INSTANT'], default: 'STANDARD' },
            destination: { type: 'string', example: 'host@upi' },
          },
          ['amount']
        ),
        responses: { 201: { description: 'Requested' } },
      },
    },
    '/notifications': { get: { tags: ['Notifications'], summary: 'List notifications (?unreadOnly=true)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'List' } } } },
    '/notifications/read-all': { patch: { tags: ['Notifications'], summary: 'Mark all notifications read', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Updated' } } } },
    '/notifications/{id}/read': { patch: { tags: ['Notifications'], summary: 'Mark notification read', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Updated' } } } },
    '/uploads/single': { post: { tags: ['Uploads'], summary: 'Upload single image/PDF (multipart field: file)', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Uploaded' } } } },
    '/uploads/multiple': { post: { tags: ['Uploads'], summary: 'Upload up to 10 images/PDFs (multipart field: files)', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Uploaded' } } } },
    '/admin/dashboard': { get: { tags: ['Admin'], summary: 'Admin KPI & revenue metrics', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Metrics' } } } },
    '/admin/users': { get: { tags: ['Admin'], summary: 'List users', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Users' } } } },
    '/admin/users/{id}/status': {
      patch: {
        tags: ['Admin'],
        summary: 'Activate/suspend/ban user',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ status: { type: 'string', enum: ['ACTIVE', 'SUSPENDED', 'BANNED'] }, reason: { type: 'string' } }, ['status']),
        responses: { 200: { description: 'Updated' } },
      },
    },
    '/admin/listings/pending': { get: { tags: ['Admin'], summary: 'Listing approval queue', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Queue' } } } },
    '/admin/listings/{id}/approve': { post: { tags: ['Admin'], summary: 'Approve spot listing', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Approved' } } } },
    '/admin/listings/{id}/reject': {
      post: {
        tags: ['Admin'],
        summary: 'Reject spot listing',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ reason: { type: 'string' } }, ['reason']),
        responses: { 200: { description: 'Rejected' } },
      },
    },
    '/admin/kyc/pending': { get: { tags: ['Admin'], summary: 'KYC verification queue', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Queue' } } } },
    '/admin/kyc/{id}/approve': { post: { tags: ['Admin'], summary: 'Approve KYC record & recompute trust level', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Approved' } } } },
    '/admin/kyc/{id}/reject': {
      post: {
        tags: ['Admin'],
        summary: 'Reject KYC record',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ note: { type: 'string' } }, ['note']),
        responses: { 200: { description: 'Rejected' } },
      },
    },
    '/admin/bookings': { get: { tags: ['Admin'], summary: 'Booking monitor', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Bookings' } } } },
    '/admin/payouts': { get: { tags: ['Admin'], summary: 'List host payouts', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Payouts' } } } },
    '/admin/payouts/{id}/process': {
      post: {
        tags: ['Admin'],
        summary: 'Process/complete/fail payout',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ status: { type: 'string', enum: ['PROCESSING', 'PAID', 'FAILED'] }, bankRef: { type: 'string' }, failureNote: { type: 'string' } }, ['status']),
        responses: { 200: { description: 'Processed' } },
      },
    },
    '/admin/disputes': { get: { tags: ['Admin'], summary: 'List disputes', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Disputes' } } } },
    '/admin/disputes/{id}/resolve': {
      post: {
        tags: ['Admin'],
        summary: 'Resolve dispute with optional refund/escrow release',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody(
          {
            status: { type: 'string', enum: ['RESOLVED', 'REJECTED'] },
            resolution: { type: 'string' },
            releaseToHost: { type: 'boolean', default: false },
            refundSeeker: { type: 'boolean', default: false },
          },
          ['status', 'resolution']
        ),
        responses: { 200: { description: 'Resolved' } },
      },
    },
    '/admin/config': { get: { tags: ['Admin'], summary: 'List all platform pricing & system configs', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Configs' } } } },
    '/admin/config/{key}': {
      put: {
        tags: ['Admin'],
        summary: 'Update a platform config key',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ value: {}, description: { type: 'string' }, isPublic: { type: 'boolean', default: true } }, ['value']),
        responses: { 200: { description: 'Updated' } },
      },
    },
    '/admin/content/faq': {
      post: {
        tags: ['Admin'],
        summary: 'Create DB-backed FAQ item',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ category: { type: 'string' }, question: { type: 'string' }, answer: { type: 'string' }, sortOrder: { type: 'integer' }, isActive: { type: 'boolean' } }, ['question', 'answer']),
        responses: { 200: { description: 'Created' } },
      },
    },
    '/admin/content/faq/{id}': { delete: { tags: ['Admin'], summary: 'Delete FAQ item', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Deleted' } } } },
    '/admin/insurance-claims': { get: { tags: ['Admin'], summary: 'List insurance claims', security: [{ bearerAuth: [] }], responses: { 200: { description: 'List' } } } },
    '/admin/insurance-claims/{id}': {
      patch: {
        tags: ['Admin'],
        summary: 'Update/approve/reject insurance claim',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ status: { type: 'string', enum: ['UNDER_REVIEW', 'APPROVED', 'REJECTED', 'PAID'] }, adminNote: { type: 'string' } }, ['status']),
        responses: { 200: { description: 'Updated' } },
      },
    },
    '/admin/support/tickets': { get: { tags: ['Admin'], summary: 'List all support tickets', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Tickets' } } } },
    '/admin/support/tickets/{id}': {
      patch: {
        tags: ['Admin'],
        summary: 'Reply/update support ticket status',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ status: { type: 'string', enum: ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'] }, adminReply: { type: 'string' } }, ['status']),
        responses: { 200: { description: 'Updated' } },
      },
    },
    '/admin/reviews/flagged': { get: { tags: ['Admin'], summary: 'List flagged reviews', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Flagged' } } } },
    '/admin/reviews/{id}/moderate': {
      patch: {
        tags: ['Admin'],
        summary: 'Approve or delete flagged review',
        security: [{ bearerAuth: [] }],
        requestBody: jsonBody({ action: { type: 'string', enum: ['APPROVE', 'DELETE'] } }, ['action']),
        responses: { 200: { description: 'Moderated' } },
      },
    },
    '/admin/audit-logs': { get: { tags: ['Admin'], summary: 'View audit logs', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Logs' } } } },
  },
});

module.exports = { buildOpenApiSpec };
