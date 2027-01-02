const { prisma, env, isProduction } = require('../../config');
const { USER_STATUS, ROLES, ADMIN_ROLES } = require('../../constants');
const {
  createOtpValue,
  isConfiguredAdminPhone,
  hashOtp,
  verifyOtpHash,
  getOtpExpiry,
  getOtpLockUntil,
  getOtpRateLimitWindowStart,
  normalizePhone,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  sanitizeUser,
  logAudit,
} = require('../../helpers');
const { sha256, isExpired, badRequest, unauthorized, tooManyRequests, logger } = require('../../utils');

const issueTokenPair = async ({ user, deviceId = null }) => {
  const accessToken = signAccessToken(user);
  const { token: refreshToken, expiresAt } = signRefreshToken(user);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      deviceId,
      tokenHash: sha256(refreshToken),
      expiresAt,
    },
  });

  return { accessToken, refreshToken, expiresAt };
};

const sendOtp = async ({ phone: rawPhone, purpose = 'LOGIN', ipAddress = null }) => {
  const phone = normalizePhone(rawPhone);

  // Check if latest OTP record is currently locked out
  const latestOtp = await prisma.otpCode.findFirst({
    where: { phone },
    orderBy: { createdAt: 'desc' },
  });

  if (latestOtp?.lockedUntil && new Date(latestOtp.lockedUntil) > new Date()) {
    throw tooManyRequests('Too many invalid OTP attempts. Account OTP is temporarily locked for 15 minutes');
  }

  // Enforce max 5 OTP requests per hour per phone number (PRD Section 5.1)
  const requestsInLastHour = await prisma.otpCode.count({
    where: {
      phone,
      createdAt: { gte: getOtpRateLimitWindowStart() },
    },
  });

  if (requestsInLastHour >= env.OTP_MAX_REQUESTS_PER_HOUR) {
    throw tooManyRequests(`Maximum ${env.OTP_MAX_REQUESTS_PER_HOUR} OTP requests per hour exceeded`);
  }

  const existingUser = await prisma.user.findUnique({
    where: { phone },
    select: { role: true },
  });
  const isAdmin = Boolean(
    (existingUser && ADMIN_ROLES.includes(existingUser.role)) || isConfiguredAdminPhone(phone)
  );

  const otpCode = createOtpValue({ isAdmin });
  const expiresAt = getOtpExpiry();

  await prisma.otpCode.create({
    data: {
      phone,
      codeHash: hashOtp(phone, otpCode),
      purpose,
      expiresAt,
      ipAddress,
    },
  });

  // In production, integrate MSG91 / Twilio / WhatsApp Business API here.
  logger.info(`OTP dispatched for ${phone} (purpose=${purpose})`);

  return {
    phone,
    expiresAt,
    expiresInSeconds: env.OTP_EXPIRY_MINUTES * 60,
    ...(!isProduction && !isAdmin && { devOtp: otpCode }),
  };
};

const verifyOtp = async ({ phone: rawPhone, otp, role, name, deviceId, platform, fcmToken, ipAddress }) => {
  const phone = normalizePhone(rawPhone);

  const otpRecord = await prisma.otpCode.findFirst({
    where: { phone, consumedAt: null },
    orderBy: { createdAt: 'desc' },
  });

  if (!otpRecord) {
    throw badRequest('No active OTP found. Please request a new OTP');
  }

  if (otpRecord.lockedUntil && new Date(otpRecord.lockedUntil) > new Date()) {
    throw tooManyRequests('OTP verification is temporarily locked due to repeated invalid attempts');
  }

  if (isExpired(otpRecord.expiresAt)) {
    throw badRequest('OTP has expired. Please request a new OTP', null, 'OTP_EXPIRED');
  }

  const isMatch = verifyOtpHash(phone, otp, otpRecord.codeHash);

  if (!isMatch) {
    const nextAttempts = otpRecord.attempts + 1;
    const shouldLock = nextAttempts >= env.OTP_MAX_ATTEMPTS;

    await prisma.otpCode.update({
      where: { id: otpRecord.id },
      data: {
        attempts: nextAttempts,
        ...(shouldLock && { lockedUntil: getOtpLockUntil() }),
      },
    });

    if (shouldLock) {
      throw tooManyRequests(`Maximum attempts reached. Locked for ${env.OTP_LOCK_MINUTES} minutes`);
    }

    throw badRequest(`Invalid OTP. ${env.OTP_MAX_ATTEMPTS - nextAttempts} attempt(s) remaining`, null, 'INVALID_OTP');
  }

  // Mark OTP consumed atomically
  await prisma.otpCode.update({
    where: { id: otpRecord.id },
    data: { consumedAt: new Date() },
  });

  let user = await prisma.user.findUnique({ where: { phone } });
  let isNewUser = false;
  const shouldBeSuperAdmin = isConfiguredAdminPhone(phone);

  if (!user) {
    isNewUser = true;
    user = await prisma.user.create({
      data: {
        phone,
        name: name || null,
        role: shouldBeSuperAdmin ? ROLES.SUPER_ADMIN : role || ROLES.SEEKER,
        wallet: { create: { balance: 0, hold: 0, currency: 'INR' } },
      },
    });

    await logAudit({
      actorId: user.id,
      action: 'USER_REGISTERED',
      entity: 'User',
      entityId: user.id,
      metadata: { role: user.role },
      ipAddress,
    });
  } else if (user.status !== USER_STATUS.ACTIVE) {
    throw unauthorized('Your account has been suspended or disabled', 'ACCOUNT_INACTIVE');
  } else if (shouldBeSuperAdmin && !ADMIN_ROLES.includes(user.role)) {
    user = await prisma.user.update({
      where: { id: user.id },
      data: { role: ROLES.SUPER_ADMIN },
    });
  }

  // Upsert device binding (PRD Section 5.1)
  if (deviceId) {
    await prisma.userDevice.upsert({
      where: { userId_deviceId: { userId: user.id, deviceId } },
      update: { platform: platform || undefined, fcmToken: fcmToken || undefined, lastSeenAt: new Date() },
      create: { userId: user.id, deviceId, platform: platform || null, fcmToken: fcmToken || null },
    });
  }

  const tokens = await issueTokenPair({ user, deviceId: deviceId || null });

  return {
    isNewUser,
    user: sanitizeUser(user, { includeContact: true }),
    tokens: {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      accessTokenExpiresIn: env.JWT_ACCESS_EXPIRES_IN,
      refreshTokenExpiresAt: tokens.expiresAt,
    },
  };
};

const refreshSession = async ({ refreshToken, deviceId = null }) => {
  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch {
    throw unauthorized('Invalid or expired refresh token', 'REFRESH_TOKEN_INVALID');
  }

  if (decoded.type !== 'refresh' || !decoded.sub) {
    throw unauthorized('Invalid refresh token payload');
  }

  const tokenHash = sha256(refreshToken);
  const storedToken = await prisma.refreshToken.findUnique({ where: { tokenHash } });

  if (!storedToken || storedToken.revokedAt || isExpired(storedToken.expiresAt)) {
    throw unauthorized('Refresh token has been revoked or expired', 'REFRESH_TOKEN_REVOKED');
  }

  const user = await prisma.user.findUnique({ where: { id: decoded.sub } });
  if (!user || user.status !== USER_STATUS.ACTIVE) {
    throw unauthorized('Account is inactive or unavailable');
  }

  // Rotate refresh token on use (PRD Section 5.1)
  const newTokens = await issueTokenPair({ user, deviceId: deviceId || storedToken.deviceId });

  await prisma.refreshToken.update({
    where: { id: storedToken.id },
    data: {
      revokedAt: new Date(),
      replacedBy: sha256(newTokens.refreshToken),
    },
  });

  return {
    accessToken: newTokens.accessToken,
    refreshToken: newTokens.refreshToken,
    accessTokenExpiresIn: env.JWT_ACCESS_EXPIRES_IN,
    refreshTokenExpiresAt: newTokens.expiresAt,
  };
};

const logout = async ({ userId, refreshToken = null, allDevices = false }) => {
  if (allDevices && userId) {
    await prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { loggedOut: 'all_devices' };
  }

  if (refreshToken) {
    await prisma.refreshToken.updateMany({
      where: { tokenHash: sha256(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  return { loggedOut: 'current_device' };
};

const changePhone = async ({ userId, newPhone: rawNewPhone, otp, ipAddress = null }) => {
  const newPhone = normalizePhone(rawNewPhone);

  const taken = await prisma.user.findUnique({ where: { phone: newPhone } });
  if (taken && taken.id !== userId) {
    throw badRequest('This mobile number is already linked to another account', null, 'PHONE_ALREADY_IN_USE');
  }

  const otpRecord = await prisma.otpCode.findFirst({
    where: { phone: newPhone, consumedAt: null },
    orderBy: { createdAt: 'desc' },
  });
  if (!otpRecord || isExpired(otpRecord.expiresAt) || !verifyOtpHash(newPhone, otp, otpRecord.codeHash)) {
    throw badRequest('Invalid or expired OTP for the new phone number', null, 'INVALID_OTP');
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.otpCode.update({ where: { id: otpRecord.id }, data: { consumedAt: new Date() } });
    return tx.user.update({ where: { id: userId }, data: { phone: newPhone } });
  });

  await logAudit({
    actorId: userId,
    action: 'PHONE_CHANGED',
    entity: 'User',
    entityId: userId,
    metadata: { newPhoneMasked: `${newPhone.slice(0, 4)}****${newPhone.slice(-2)}` },
    ipAddress,
  });

  return sanitizeUser(updated, { includeContact: true });
};

module.exports = {
  sendOtp,
  verifyOtp,
  refreshSession,
  logout,
  changePhone,
};
