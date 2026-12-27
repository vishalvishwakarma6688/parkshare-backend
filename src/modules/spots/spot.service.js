const { prisma, env } = require('../../config');
const { SPOT_STATUS, ACTIVE_BOOKING_STATUSES, BOOKING_STATUS } = require('../../constants');
const {
  formatSpot,
  sanitizeUser,
  parsePagination,
  buildPaginationMeta,
  computeHostBadges,
  logAudit,
} = require('../../helpers');
const {
  stringifyJsonSafe,
  getBoundingBox,
  haversineDistanceKm,
  roundMoney,
  notFound,
  forbidden,
  badRequest,
  conflict,
} = require('../../utils');

const createSpot = async (hostId, payload, ipAddress = null) => {
  const { pricing, photos = [], rules = [], hostLat, hostLng, submitAsDraft = false, ...spotData } = payload;

  // Enforce PRD Section 4.2 rules when submitting for approval
  if (!submitAsDraft) {
    if (photos.length < env.MIN_SPOT_PHOTOS) {
      throw badRequest(`At least ${env.MIN_SPOT_PHOTOS} photos are required to submit a listing for review`);
    }
    if (!spotData.societyDeclaration) {
      throw badRequest('You must confirm the society/parking permission declaration before submitting');
    }
  }

  // Geo-verification check (PRD Section 5.4): host must be physically near the spot if GPS supplied
  if (hostLat !== undefined && hostLng !== undefined) {
    const distanceKm = haversineDistanceKm(hostLat, hostLng, spotData.lat, spotData.lng);
    if (distanceKm > env.HOST_GEO_CHECK_MAX_KM) {
      throw badRequest(
        `Geo-verification failed: you appear to be ${distanceKm} km away from the pinned spot (max ${env.HOST_GEO_CHECK_MAX_KM} km)`,
        null,
        'GEO_VERIFICATION_FAILED'
      );
    }
  }

  // Duplicate listing detection (PRD Section 5.4)
  if (spotData.societyName && spotData.spotNumber) {
    const duplicate = await prisma.spot.findFirst({
      where: {
        societyName: spotData.societyName,
        tower: spotData.tower || null,
        spotNumber: spotData.spotNumber,
        status: { not: SPOT_STATUS.REJECTED },
      },
    });
    if (duplicate) {
      throw conflict('A listing for this society, tower, and spot number already exists', 'DUPLICATE_LISTING');
    }
  }

  const spot = await prisma.spot.create({
    data: {
      ...spotData,
      hostId,
      photos: stringifyJsonSafe(photos, '[]'),
      rules: stringifyJsonSafe(rules, '[]'),
      status: submitAsDraft ? SPOT_STATUS.DRAFT : SPOT_STATUS.PENDING_APPROVAL,
      ...(pricing && {
        pricing: {
          create: {
            hourly: pricing.hourly ?? null,
            daily: pricing.daily ?? null,
            monthly: pricing.monthly ?? null,
            deposit: pricing.deposit ?? 0,
          },
        },
      }),
    },
    include: {
      pricing: true,
      availability: true,
    },
  });

  await logAudit({
    actorId: hostId,
    action: submitAsDraft ? 'SPOT_DRAFT_CREATED' : 'SPOT_SUBMITTED',
    entity: 'Spot',
    entityId: spot.id,
    ipAddress,
  });

  return formatSpot(spot, { includeSensitive: true });
};

const getSpotById = async (spotId, requester = null) => {
  const spot = await prisma.spot.findUnique({
    where: { id: spotId },
    include: {
      host: true,
      pricing: true,
      availability: { where: { isActive: true }, orderBy: { dayOfWeek: 'asc' } },
      blackouts: { where: { endDatetime: { gte: new Date() } }, orderBy: { startDatetime: 'asc' } },
    },
  });

  if (!spot) throw notFound('Parking spot not found');
  const includeSensitive =
    requester && (requester.id === spot.hostId || ['SUPPORT', 'ADMIN', 'SUPER_ADMIN'].includes(requester.role));
  const badges = await computeHostBadges(spot.hostId);
  return {
    ...formatSpot(spot, { includeSensitive: Boolean(includeSensitive) }),
    hostBadges: badges,
  };
};

const updateSpot = async (spotId, userId, payload) => {
  const existing = await prisma.spot.findUnique({ where: { id: spotId } });
  if (!existing) throw notFound('Parking spot not found');
  if (existing.hostId !== userId) throw forbidden('You can only update your own parking spots');

  const { pricing, photos, rules, ...spotData } = payload;

  // Hosts can only resume a PAUSED listing back to ACTIVE (cannot bypass admin approval)
  if (spotData.status === SPOT_STATUS.ACTIVE && existing.status !== SPOT_STATUS.PAUSED) {
    throw forbidden('Only paused listings can be resumed directly. Submit new listings for admin approval.');
  }

  // Enforce PRD Section 4.2 rules when promoting a DRAFT listing to PENDING_APPROVAL
  if (spotData.status === SPOT_STATUS.PENDING_APPROVAL) {
    const finalPhotos = photos !== undefined ? photos : JSON.parse(existing.photos || '[]');
    const finalDeclaration =
      spotData.societyDeclaration !== undefined ? spotData.societyDeclaration : existing.societyDeclaration;
    if (finalPhotos.length < env.MIN_SPOT_PHOTOS) {
      throw badRequest(`At least ${env.MIN_SPOT_PHOTOS} photos are required before submitting for review`);
    }
    if (!finalDeclaration) {
      throw badRequest('You must confirm the society/parking permission declaration before submitting');
    }
  }

  const updated = await prisma.spot.update({
    where: { id: spotId },
    data: {
      ...spotData,
      ...(photos !== undefined && { photos: stringifyJsonSafe(photos, '[]') }),
      ...(rules !== undefined && { rules: stringifyJsonSafe(rules, '[]') }),
      ...(pricing && {
        pricing: {
          upsert: {
            create: {
              hourly: pricing.hourly ?? null,
              daily: pricing.daily ?? null,
              monthly: pricing.monthly ?? null,
              deposit: pricing.deposit ?? 0,
            },
            update: {
              hourly: pricing.hourly ?? undefined,
              daily: pricing.daily ?? undefined,
              monthly: pricing.monthly ?? undefined,
              deposit: pricing.deposit ?? undefined,
            },
          },
        },
      }),
    },
    include: { pricing: true, availability: true },
  });

  return formatSpot(updated);
};

const searchSpots = async (query) => {
  const { lat, lng, radius, q, from, to, type, vehicleSize, hasEv, maxHourlyPrice } = query;
  const { page, limit, skip } = parsePagination(query);

  const bbox = getBoundingBox(lat, lng, radius);
  const keyword = q ? q.trim() : '';

  const where = {
    status: SPOT_STATUS.ACTIVE,
    // When searching by keyword (city, society, title, address), search globally across ACTIVE spots
    ...(keyword
      ? {
          OR: [
            { title: { contains: keyword } },
            { societyName: { contains: keyword } },
            { address: { contains: keyword } },
            { city: { contains: keyword } },
            { pincode: { contains: keyword } },
          ],
        }
      : {
          lat: { gte: bbox.minLat, lte: bbox.maxLat },
          lng: { gte: bbox.minLng, lte: bbox.maxLng },
        }),
    ...(type && { type }),
    ...(vehicleSize && { vehicleSize }),
    ...(hasEv !== undefined && { hasEv: hasEv === 'true' }),
    ...(maxHourlyPrice && { pricing: { hourly: { lte: maxHourlyPrice } } }),
  };

  if (from && to) {
    const start = new Date(from);
    const end = new Date(to);
    if (end <= start) throw badRequest('Query param "to" must be after "from"');

    // Exclude spots with overlapping active bookings or blackouts
    where.bookings = {
      none: {
        status: { in: ACTIVE_BOOKING_STATUSES },
        startTime: { lt: end },
        endTime: { gt: start },
      },
    };
    where.blackouts = {
      none: {
        startDatetime: { lt: end },
        endDatetime: { gt: start },
      },
    };
  }

  const candidates = await prisma.spot.findMany({
    where,
    include: { pricing: true, host: true },
  });

  // Compute exact Haversine distance and sort nearest-first
  const matched = candidates
    .map((spot) => ({
      ...formatSpot(spot),
      distanceKm: haversineDistanceKm(lat, lng, spot.lat, spot.lng),
    }))
    .filter((spot) => (keyword ? true : spot.distanceKm <= radius))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const total = matched.length;
  const items = matched.slice(skip, skip + limit);

  return {
    items,
    pagination: buildPaginationMeta({ total, page, limit }),
  };
};

const listHostSpots = async (hostId, query) => {
  const { page, limit, skip } = parsePagination(query);

  const [spots, total] = await Promise.all([
    prisma.spot.findMany({
      where: { hostId },
      include: { pricing: true, availability: true },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.spot.count({ where: { hostId } }),
  ]);

  return {
    items: spots.map(formatSpot),
    pagination: buildPaginationMeta({ total, page, limit }),
  };
};

const setAvailability = async (spotId, userId, slots) => {
  const spot = await prisma.spot.findUnique({ where: { id: spotId } });
  if (!spot) throw notFound('Parking spot not found');
  if (spot.hostId !== userId) throw forbidden('You can only edit availability for your own spot');

  await prisma.$transaction([
    prisma.spotAvailability.deleteMany({ where: { spotId } }),
    prisma.spotAvailability.createMany({
      data: slots.map((slot) => ({
        spotId,
        dayOfWeek: slot.dayOfWeek,
        startTime: slot.startTime,
        endTime: slot.endTime,
        validFrom: slot.validFrom ? new Date(slot.validFrom) : null,
        validTo: slot.validTo ? new Date(slot.validTo) : null,
        isActive: slot.isActive,
      })),
    }),
  ]);

  return prisma.spotAvailability.findMany({
    where: { spotId },
    orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
  });
};

const addBlackout = async (spotId, userId, payload) => {
  const spot = await prisma.spot.findUnique({ where: { id: spotId } });
  if (!spot) throw notFound('Parking spot not found');
  if (spot.hostId !== userId) throw forbidden('You can only add blackouts for your own spot');

  const startDatetime = new Date(payload.startDatetime);
  const endDatetime = new Date(payload.endDatetime);
  if (endDatetime <= startDatetime) {
    throw badRequest('Blackout end datetime must be after start datetime');
  }

  return prisma.spotBlackout.create({
    data: {
      spotId,
      startDatetime,
      endDatetime,
      reason: payload.reason || null,
    },
  });
};

const getSuggestedPrice = async ({ lat, lng, radius = 5, type, vehicleSize }) => {
  const bbox = getBoundingBox(lat, lng, radius);

  const nearby = await prisma.spot.findMany({
    where: {
      status: SPOT_STATUS.ACTIVE,
      lat: { gte: bbox.minLat, lte: bbox.maxLat },
      lng: { gte: bbox.minLng, lte: bbox.maxLng },
      ...(type && { type }),
      ...(vehicleSize && { vehicleSize }),
    },
    include: { pricing: true },
  });

  const avg = (values) => {
    const valid = values.filter((v) => typeof v === 'number' && v > 0);
    if (valid.length === 0) return null;
    return {
      min: Math.min(...valid),
      avg: roundMoney(valid.reduce((sum, v) => sum + v, 0) / valid.length),
      max: Math.max(...valid),
    };
  };

  const recentBookingCount = nearby.length
    ? await prisma.booking.count({
        where: {
          spotId: { in: nearby.map((s) => s.id) },
          createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
        },
      })
    : 0;

  const bookingsPerSpot = nearby.length > 0 ? recentBookingCount / nearby.length : 0;
  const demandMultiplier = bookingsPerSpot >= 15 ? 1.25 : bookingsPerSpot >= 5 ? 1.1 : 1.0;
  const demandLevel = bookingsPerSpot >= 15 ? 'HIGH' : bookingsPerSpot >= 5 ? 'MEDIUM' : 'LOW';

  return {
    sampleSize: nearby.length,
    radiusKm: radius,
    demandInsights: {
      level: demandLevel,
      recentBookings30d: recentBookingCount,
      suggestedMultiplier: demandMultiplier,
      weekendPeakTip: 'Increase hourly rate by 15–25% during weekends or nearby events.',
    },
    hourly: avg(nearby.map((s) => s.pricing?.hourly)) || { min: 20, avg: 35, max: 60 },
    daily: avg(nearby.map((s) => s.pricing?.daily)) || { min: 100, avg: 150, max: 250 },
    monthly: avg(nearby.map((s) => s.pricing?.monthly)) || { min: 2000, avg: 2800, max: 4500 },
    source: nearby.length > 0 ? 'LOCALITY_MARKET' : 'DEFAULT_BENCHMARK',
  };
};

const getHostAnalytics = async (hostId) => {
  const spots = await prisma.spot.findMany({
    where: { hostId },
    include: {
      pricing: true,
      bookings: {
        where: { status: BOOKING_STATUS.COMPLETED },
        select: { hostPayout: true, overstayAmount: true },
      },
      _count: { select: { bookings: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  const badges = await computeHostBadges(hostId);

  const perSpot = spots.map((spot) => {
    const earnings = spot.bookings.reduce(
      (sum, b) => sum + b.hostPayout + (b.overstayAmount || 0),
      0
    );
    return {
      id: spot.id,
      title: spot.title,
      status: spot.status,
      city: spot.city,
      ratingAvg: spot.ratingAvg,
      ratingCount: spot.ratingCount,
      totalBookings: spot._count.bookings,
      completedBookings: spot.bookings.length,
      totalEarned: roundMoney(earnings),
    };
  });

  return {
    hostBadges: badges,
    summary: {
      totalSpots: spots.length,
      totalCompletedBookings: perSpot.reduce((sum, s) => sum + s.completedBookings, 0),
      totalEarned: roundMoney(perSpot.reduce((sum, s) => sum + s.totalEarned, 0)),
    },
    spots: perSpot,
  };
};

const getHostDashboard = async (hostId) => {
  const now = new Date();
  const [totalSpots, activeSpots, pendingSpots, wallet, pendingRequests, upcomingBookings, activeBookings, completedStats] =
    await Promise.all([
      prisma.spot.count({ where: { hostId } }),
      prisma.spot.count({ where: { hostId, status: SPOT_STATUS.ACTIVE } }),
      prisma.spot.count({ where: { hostId, status: SPOT_STATUS.PENDING_APPROVAL } }),
      prisma.wallet.findUnique({ where: { userId: hostId } }),
      prisma.booking.count({ where: { spot: { hostId }, status: BOOKING_STATUS.PENDING_HOST_APPROVAL } }),
      prisma.booking.count({
        where: { spot: { hostId }, status: BOOKING_STATUS.CONFIRMED, startTime: { gte: now } },
      }),
      prisma.booking.count({ where: { spot: { hostId }, status: BOOKING_STATUS.CHECKED_IN } }),
      prisma.booking.aggregate({
        where: { spot: { hostId }, status: BOOKING_STATUS.COMPLETED },
        _count: { id: true },
        _sum: { hostPayout: true, overstayAmount: true },
      }),
    ]);

  return {
    spots: { total: totalSpots, active: activeSpots, pendingApproval: pendingSpots },
    bookings: {
      pendingRequests,
      upcoming: upcomingBookings,
      active: activeBookings,
      completed: completedStats._count.id,
    },
    earnings: {
      totalEarned: roundMoney((completedStats._sum.hostPayout || 0) + (completedStats._sum.overstayAmount || 0)),
      walletBalance: wallet?.balance || 0,
      walletHold: wallet?.hold || 0,
      currency: wallet?.currency || 'INR',
    },
  };
};

const getSpotCalendar = async (spotId, hostId, { from, to }) => {
  const spot = await prisma.spot.findUnique({ where: { id: spotId } });
  if (!spot) throw notFound('Parking spot not found');
  if (spot.hostId !== hostId) throw forbidden('Only the spot host can view the calendar');

  const start = from ? new Date(from) : new Date();
  const end = to ? new Date(to) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  const [availability, blackouts, bookings] = await Promise.all([
    prisma.spotAvailability.findMany({ where: { spotId }, orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] }),
    prisma.spotBlackout.findMany({
      where: { spotId, startDatetime: { lt: end }, endDatetime: { gt: start } },
      orderBy: { startDatetime: 'asc' },
    }),
    prisma.booking.findMany({
      where: {
        spotId,
        status: { in: [BOOKING_STATUS.PENDING_HOST_APPROVAL, BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.CHECKED_IN] },
        startTime: { lt: end },
        endTime: { gt: start },
      },
      select: {
        id: true,
        bookingCode: true,
        status: true,
        startTime: true,
        endTime: true,
        seeker: { select: { id: true, name: true, trustLevel: true } },
      },
      orderBy: { startTime: 'asc' },
    }),
  ]);

  return { spotId, range: { from: start, to: end }, availability, blackouts, bookings };
};

const listSpotReviews = async (spotId, query) => {
  const spot = await prisma.spot.findUnique({ where: { id: spotId } });
  if (!spot) throw notFound('Parking spot not found');

  const { page, limit, skip } = parsePagination(query);
  const where = { booking: { spotId }, revieweeId: spot.hostId, isFlagged: false };

  const [reviews, total] = await Promise.all([
    prisma.review.findMany({
      where,
      include: { reviewer: true },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.review.count({ where }),
  ]);

  return {
    items: reviews.map((r) => ({ ...r, reviewer: sanitizeUser(r.reviewer) })),
    pagination: buildPaginationMeta({ total, page, limit }),
    ratingSummary: { average: spot.ratingAvg, count: spot.ratingCount },
  };
};

/**
 * Dynamic demand heatmap aggregation over lat/lng grid cells (PRD Section 3.3).
 */
const getDemandHeatmap = async ({ lat, lng, radius = 10, gridSizeKm = 1 }) => {
  const bbox = getBoundingBox(lat, lng, radius);
  const spots = await prisma.spot.findMany({
    where: {
      status: SPOT_STATUS.ACTIVE,
      lat: { gte: bbox.minLat, lte: bbox.maxLat },
      lng: { gte: bbox.minLng, lte: bbox.maxLng },
    },
    include: {
      pricing: true,
      _count: {
        select: {
          bookings: { where: { createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } } },
        },
      },
    },
  });

  const cellDeg = gridSizeKm / 111.32;
  const cells = new Map();

  spots.forEach((spot) => {
    const cellLat = Math.round(spot.lat / cellDeg) * cellDeg;
    const cellLng = Math.round(spot.lng / cellDeg) * cellDeg;
    const key = `${cellLat.toFixed(4)}:${cellLng.toFixed(4)}`;

    if (!cells.has(key)) {
      cells.set(key, {
        lat: Number(cellLat.toFixed(5)),
        lng: Number(cellLng.toFixed(5)),
        spotCount: 0,
        bookings30d: 0,
        hourlySum: 0,
        hourlyCount: 0,
      });
    }

    const cell = cells.get(key);
    cell.spotCount += 1;
    cell.bookings30d += spot._count.bookings;
    if (spot.pricing?.hourly) {
      cell.hourlySum += spot.pricing.hourly;
      cell.hourlyCount += 1;
    }
  });

  const grid = Array.from(cells.values()).map((c) => {
    const score = Math.min(100, Math.round(c.bookings30d * 5 + c.spotCount * 10));
    return {
      lat: c.lat,
      lng: c.lng,
      spotCount: c.spotCount,
      bookings30d: c.bookings30d,
      avgHourlyPrice: c.hourlyCount > 0 ? roundMoney(c.hourlySum / c.hourlyCount) : null,
      demandScore: score,
      heatLevel: score >= 70 ? 'HIGH' : score >= 35 ? 'MEDIUM' : 'LOW',
    };
  });

  return {
    center: { lat, lng },
    radiusKm: radius,
    gridSizeKm,
    cells: grid.sort((a, b) => b.demandScore - a.demandScore),
  };
};

module.exports = {
  createSpot,
  getSpotById,
  updateSpot,
  searchSpots,
  listHostSpots,
  setAvailability,
  addBlackout,
  getSuggestedPrice,
  getHostDashboard,
  getHostAnalytics,
  getSpotCalendar,
  listSpotReviews,
  getDemandHeatmap,
};
