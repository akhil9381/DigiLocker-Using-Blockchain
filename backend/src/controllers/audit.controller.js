'use strict';

const auditService = require('../services/audit.service');
const ApiResponse = require('../utils/ApiResponse');

async function getAuditLogs(req, res, next) {
  try {
    const { logs, pagination } = await auditService.listAuditLogs({
      user: req.user,
      ...req.query,
      scopeAll: false,
    });

    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Audit logs retrieved',
      data: { logs },
      meta: { pagination },
    });
  } catch (err) {
    return next(err);
  }
}

async function getPlatformAuditLogs(req, res, next) {
  try {
    const { logs, pagination } = await auditService.listAuditLogs({
      user: req.user,
      ...req.query,
      scopeAll: true,
    });

    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Platform audit logs retrieved',
      data: { logs },
      meta: { pagination },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getAuditLogs,
  getPlatformAuditLogs,
};
