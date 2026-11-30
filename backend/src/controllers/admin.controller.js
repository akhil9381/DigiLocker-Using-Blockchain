'use strict';

const adminService = require('../services/admin.service');
const ApiResponse = require('../utils/ApiResponse');

async function getAnalytics(_req, res, next) {
  try {
    const analytics = await adminService.getPlatformAnalytics();
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Platform analytics retrieved',
      data: { analytics },
    });
  } catch (err) {
    return next(err);
  }
}

async function listUsers(req, res, next) {
  try {
    const { users, pagination } = await adminService.listUsers(req.query);
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Users retrieved',
      data: { users },
      meta: { pagination },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateUserStatus(req, res, next) {
  try {
    const user = await adminService.updateUserStatus({
      adminUser: req.user,
      targetUserId: req.params.id,
      isActive: req.body.isActive,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: `User account ${user.isActive ? 'activated' : 'deactivated'}`,
      data: { user },
    });
  } catch (err) {
    return next(err);
  }
}

async function listIssuers(req, res, next) {
  try {
    const { issuers, pagination } = await adminService.listIssuers(req.query);
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Issuers retrieved with on-chain status',
      data: { issuers },
      meta: { pagination },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateIssuerApproval(req, res, next) {
  try {
    const issuer = await adminService.updateIssuerApproval({
      adminUser: req.user,
      issuerId: req.params.id,
      status: req.body.status,
      note: req.body.note,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: `Issuer marked as ${issuer.issuerApprovalStatus}`,
      data: { issuer },
    });
  } catch (err) {
    return next(err);
  }
}

async function listCredentials(req, res, next) {
  try {
    const { credentials, pagination } = await adminService.listAllCredentials(req.query);
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Platform credentials retrieved',
      data: { credentials },
      meta: { pagination },
    });
  } catch (err) {
    return next(err);
  }
}

async function listTransactions(req, res, next) {
  try {
    const { transactions, pagination } = await adminService.listBlockchainTransactions(req.query);
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Blockchain transaction history retrieved',
      data: { transactions },
      meta: { pagination },
    });
  } catch (err) {
    return next(err);
  }
}

async function listSuspiciousActivity(req, res, next) {
  try {
    const { events, pagination } = await adminService.listSuspiciousActivity(req.query);
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Suspicious activity logs retrieved',
      data: { events },
      meta: { pagination },
    });
  } catch (err) {
    return next(err);
  }
}

async function getSystemConfig(_req, res, next) {
  try {
    const config = await adminService.getSystemConfig();
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'System configuration retrieved',
      data: { config },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getAnalytics,
  listUsers,
  updateUserStatus,
  listIssuers,
  updateIssuerApproval,
  listCredentials,
  listTransactions,
  listSuspiciousActivity,
  getSystemConfig,
};
