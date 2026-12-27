const { prisma } = require('../config/database');
const { logger } = require('../utils/logger');
const { stringifyJsonSafe } = require('../utils/json');

const logAudit = async ({ actorId = null, action, entity, entityId = null, metadata = null, ipAddress = null }) => {
  try {
    await prisma.auditLog.create({
      data: {
        actorId,
        action,
        entity,
        entityId,
        metadata: metadata ? stringifyJsonSafe(metadata, '{}') : null,
        ipAddress,
      },
    });
  } catch (err) {
    // Audit logging failures should never crash user-facing requests, but must be logged
    logger.error('Failed to write audit log', { action, entity, entityId, error: err.message });
  }
};

module.exports = { logAudit };
