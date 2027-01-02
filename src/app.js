const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const { env, buildCorsOptions } = require('./config');
const {
  attachRequestId,
  httpLogger,
  apiRateLimiter,
  notFoundHandler,
  globalErrorHandler,
  uploadDirectory,
} = require('./middlewares');
const apiRoutes = require('./routes');
const { getHealth } = require('./modules/health/health.controller');

const createApp = () => {
  const app = express();

  app.set('trust proxy', 1);

  // Request correlation ID & HTTP access logging into Winston (all.log + console)
  app.use(attachRequestId);
  app.use(httpLogger);

  // Strict CSP everywhere except Swagger UI route (/api/v1/docs)
  const strictHelmet = helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } });
  const docsHelmet = helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });
  app.use((req, res, next) => {
    if (req.path.startsWith(`${env.API_PREFIX}/docs`)) {
      return docsHelmet(req, res, next);
    }
    return strictHelmet(req, res, next);
  });
  app.use(cors(buildCorsOptions()));
  app.use(compression());
  app.use(apiRateLimiter);

  // Body parsing
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // Static uploaded media serving (replace with S3/R2 signed URLs in production)
  app.use('/uploads', express.static(uploadDirectory));

  // Root banner
  app.get('/', (_req, res) => {
    res.json({
      success: true,
      message: `Welcome to ${env.APP_NAME}`,
      health: '/health',
      apiHealth: `${env.API_PREFIX}/health`,
      docs: `${env.API_PREFIX}/docs`,
    });
  });

  // Top-level health check (for Render, Docker, and load balancers)
  app.get('/health', getHealth);

  // Mount versioned API routes
  app.use(env.API_PREFIX, apiRoutes);

  // Error handling pipeline
  app.use(notFoundHandler);
  app.use(globalErrorHandler);

  return app;
};

module.exports = { createApp };
