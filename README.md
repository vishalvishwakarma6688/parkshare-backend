# ParkShare Backend API

Function-based Node.js + Express + SQLite (Prisma) REST API following a modular monolith architecture aligned with [ParkShare_Product_Document.md](../ParkShare_Product_Document.md).

## Live Deployments

- **Backend API Health:** https://parkshare-backend-emd8.onrender.com/api/v1/health
- **Public Web App:** https://parkshare-application.vercel.app/
- **Admin Console:** https://parkshare-admin-web.vercel.app/login

## Folder Structure

```text
backend/
├── logs/                  # Winston log files (all.log, error.log, exceptions.log, rejections.log)
├── prisma/
│   ├── schema.prisma      # SQLite database schema
│   └── seed.js            # Sample Noida Sector 62 data
├── uploads/               # Local upload staging directory
├── src/
│   ├── config/            # env validation (Zod), CORS, Prisma singleton
│   ├── constants/         # Roles, trust levels, statuses, HTTP status codes
│   ├── docs/              # OpenAPI 3.0 specification (Swagger UI at /api/v1/docs)
│   ├── helpers/           # Domain helpers (JWT, OTP, pagination, pricing, refund, sanitize, audit, notifications, trust, escrow, availability)
│   ├── jobs/              # Background lifecycle jobs (expire unanswered requests, auto-confirm check-outs)
│   ├── utils/             # Generic utilities (Winston logger, apiError, apiResponse, asyncHandler, crypto, date, geo, json)
│   ├── middlewares/       # Auth/RBAC, Zod validator, error handler, rate limiter, request logger, Multer 2 upload
│   ├── modules/           # Feature modules (routes -> validator -> controller -> service)
│   │   ├── health/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── spots/
│   │   ├── bookings/
│   │   ├── payments/
│   │   ├── passes/
│   │   ├── waitlist/
│   │   ├── referrals/
│   │   ├── reviews/
│   │   ├── messages/
│   │   ├── disputes/
│   │   ├── support/
│   │   ├── content/
│   │   ├── societies/
│   │   ├── corporate/
│   │   ├── gate/
│   │   ├── notifications/
│   │   ├── uploads/
│   │   └── admin/
│   ├── routes/            # Versioned API router (/api/v1)
│   ├── app.js             # Express app factory
│   └── server.js          # Entrypoint & graceful shutdown
├── .env.example
├── nodemon.json
└── package.json
```

## Quick Start

```bash
npm install
npm run db:generate
npm run db:push
npm run db:seed
npm run dev
```

Health check: `GET http://localhost:5000/api/v1/health`
Swagger UI Docs: `GET http://localhost:5000/api/v1/docs`
OpenAPI JSON: `GET http://localhost:5000/api/v1/docs.json`

## Logging (Winston)

All application, database (dev), and HTTP request logs (via Morgan) are written to:
- `logs/all.log` — complete log stream (all levels)
- `logs/error.log` — error-level logs only
- `logs/exceptions.log` — uncaught exceptions
- `logs/rejections.log` — unhandled promise rejections

## Real-Time Socket.IO Events

Connect with JWT in handshake:
```js
io('http://localhost:5000', { auth: { token: '<accessToken>' } });
```

- **Client → Server:** `booking:join`, `booking:leave`, `chat:send`, `chat:typing`, `chat:read`
- **Server → Client:** `connected`, `chat:new_message`, `chat:message_alert`, `chat:typing`, `chat:read_receipt`, `notification:new`, `booking:status_updated`, `admin:alert`

## Development Auth Notes

- **Mobile OTP (static in dev only):** `OTP_DEV_FIXED_CODE=123456` in `.env`. Third-party SMS/WhatsApp OTP can be plugged in later inside `src/modules/auth/auth.service.js`.
- **JWT & Refresh Tokens (always dynamic):** Generated dynamically on every `verify-otp` / `refresh` call using `jsonwebtoken` with unique `jti`, signed with `.env` secrets, SHA-256 hashed, stored in `refresh_tokens`, and rotated on use.
- **No dummy users seeded:** `npm run db:seed` only seeds `platform_configs` and default `faq_items`. Create users via Postman using `POST /api/v1/auth/send-otp` → `POST /api/v1/auth/verify-otp`.
- To promote your own account to `SUPER_ADMIN` locally, use `npm run db:studio` and change the user's `role` column to `SUPER_ADMIN`.
