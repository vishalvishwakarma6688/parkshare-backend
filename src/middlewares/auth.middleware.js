const { prisma } = require('../config/database');
const { TRUST_RANK, USER_STATUS } = require('../constants');
const { verifyAccessToken } = require('../helpers/jwt.helper');
const { unauthorized, forbidden } = require('../utils/apiError');
const { asyncHandler } = require('../utils/asyncHandler');

const extractBearerToken = (req) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
};

const authenticate = asyncHandler(async (req, _res, next) => {
  const token = extractBearerToken(req);
  if (!token) {
    throw unauthorized('Missing Bearer authorization token');
  }

  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch {
    throw unauthorized('Invalid or expired access token', 'TOKEN_EXPIRED');
  }

  if (decoded.type !== 'access' || !decoded.sub) {
    throw unauthorized('Invalid access token payload');
  }

  const user = await prisma.user.findUnique({
    where: { id: decoded.sub },
    select: {
      id: true,
      phone: true,
      name: true,
      email: true,
      photoUrl: true,
      role: true,
      trustLevel: true,
      status: true,
      language: true,
      createdAt: true,
    },
  });

  if (!user || user.status !== USER_STATUS.ACTIVE) {
    throw unauthorized('Account is inactive or unavailable', 'ACCOUNT_INACTIVE');
  }

  req.user = user;
  next();
});

const optionalAuthenticate = asyncHandler(async (req, _res, next) => {
  const token = extractBearerToken(req);
  if (!token) return next();

  try {
    const decoded = verifyAccessToken(token);
    if (decoded.type === 'access' && decoded.sub) {
      const user = await prisma.user.findUnique({
        where: { id: decoded.sub },
        select: { id: true, role: true, trustLevel: true, status: true },
      });
      if (user && user.status === USER_STATUS.ACTIVE) {
        req.user = user;
      }
    }
  } catch {
    // Ignore invalid optional tokens
  }
  return next();
});

const authorize = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(unauthorized());
  }

  // Users with BOTH role can access both HOST and SEEKER routes
  const userRoles = req.user.role === 'BOTH' ? ['HOST', 'SEEKER', 'BOTH'] : [req.user.role];
  const isAllowed = allowedRoles.some((role) => userRoles.includes(role));

  if (!isAllowed) {
    return next(forbidden(`Required role: ${allowedRoles.join(' or ')}`));
  }
  return next();
};

const requireTrustLevel = (minLevel) => (req, _res, next) => {
  if (!req.user) {
    return next(unauthorized());
  }
  const userRank = TRUST_RANK[req.user.trustLevel] ?? 0;
  const requiredRank = TRUST_RANK[minLevel] ?? 0;

  if (userRank < requiredRank) {
    return next(forbidden(`Minimum trust level required: ${minLevel}`, 'TRUST_LEVEL_LOW'));
  }
  return next();
};

module.exports = {
  authenticate,
  optionalAuthenticate,
  authorize,
  requireTrustLevel,
};
