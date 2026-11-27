'use strict';

const AuditLog = require('../models/AuditLog');
const { ROLES } = require('../models/User');
const logger = require('../utils/logger');

/**
 * Persists an append-only audit log event. Never throws so business flows aren't broken by telemetry.
 */
async function recordAudit({
  actor = null,
  action,
  resourceType,
  resourceId = null,
  status = 'SUCCESS',
  metadata = {},
  txHash = null,
  req = null,
}) {
  try {
    const actorId = actor?._id || actor?.id || null;
    const actorEmail = actor?.email || null;
    const actorRole = actor?.role || 'ANONYMOUS';

    const forwardedFor = req?.headers?.['x-forwarded-for'];
    const ipAddress =
      (typeof forwardedFor === 'string' && forwardedFor.split(',')[0].trim()) ||
      req?.ip ||
      null;
    const userAgent =
      (typeof req?.get === 'function' ? req.get('user-agent') : req?.headers?.['user-agent']) ||
      null;

    return await AuditLog.create({
      actorId,
      actorEmail,
      actorRole,
      action,
      resourceType,
      resourceId,
      status,
      metadata,
      txHash,
      ipAddress,
      userAgent,
    });
  } catch (err) {
    logger.error({ err, action, resourceType }, 'Failed to write audit log');
    return null;
  }
}

/**
 * Lists paginated audit logs scoped to the requesting user unless scopeAll=true for ADMIN.
 */
async function listAuditLogs({
  user,
  page = 1,
  limit = 20,
  action,
  resourceType,
  status,
  scopeAll = false,
}) {
  const filter = {};

  if (!(scopeAll && user.role === ROLES.ADMIN)) {
    filter.actorId = user.id;
  }
  if (action) {
    filter.action = action;
  }
  if (resourceType) {
    filter.resourceType = resourceType;
  }
  if (status) {
    filter.status = status;
  }

  const skip = (page - 1) * limit;

  const [logs, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    AuditLog.countDocuments(filter),
  ]);

  return {
    logs,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

module.exports = {
  recordAudit,
  listAuditLogs,
};
