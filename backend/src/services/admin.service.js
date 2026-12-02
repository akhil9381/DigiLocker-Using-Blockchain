'use strict';

const env = require('../config/env');
const { User, ROLES, ISSUER_APPROVAL_STATUS } = require('../models/User');
const { Document, DOCUMENT_STATUS } = require('../models/Document');
const { Credential, CREDENTIAL_STATUS } = require('../models/Credential');
const { ConsentShare, CONSENT_STATUS } = require('../models/ConsentShare');
const { VerificationRequest, REQUEST_STATUS } = require('../models/VerificationRequest');
const { DocumentRequest, DOCUMENT_REQUEST_STATUS } = require('../models/DocumentRequest');
const { VerificationLog } = require('../models/VerificationLog');
const AuditLog = require('../models/AuditLog');
const blockchainService = require('./blockchain.service');
const zkpService = require('./zkp.service');
const { createNotification } = require('./notification.service');
const { recordAudit } = require('./audit.service');
const ApiError = require('../utils/ApiError');

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function getPlatformAnalytics() {
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [
    userCountsByRole,
    issuerApprovals,
    totalDocuments,
    anchoredDocuments,
    credentialCounts,
    activeConsents,
    requestCounts,
    docRequestCounts,
    zkpTotal,
    zkpValid,
    suspiciousFailures24h,
  ] = await Promise.all([
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    User.aggregate([
      { $match: { role: ROLES.ISSUER } },
      { $group: { _id: '$issuerApprovalStatus', count: { $sum: 1 } } },
    ]),
    Document.countDocuments({ status: DOCUMENT_STATUS.ACTIVE }),
    Document.countDocuments({ status: DOCUMENT_STATUS.ACTIVE, anchoredOnChain: true }),
    Credential.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    ConsentShare.countDocuments({ status: CONSENT_STATUS.ACTIVE }),
    VerificationRequest.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    DocumentRequest.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    VerificationLog.countDocuments({}),
    VerificationLog.countDocuments({ verdict: 'VALID' }),
    AuditLog.countDocuments({ status: 'FAILURE', createdAt: { $gte: since24h } }),
  ]);

  const toMap = (arr) => Object.fromEntries(arr.map((row) => [row._id, row.count]));
  const rolesMap = toMap(userCountsByRole);
  const issuerMap = toMap(issuerApprovals);
  const credMap = toMap(credentialCounts);
  const reqMap = toMap(requestCounts);
  const docReqMap = toMap(docRequestCounts);

  return {
    users: {
      total: Object.values(rolesMap).reduce((sum, n) => sum + n, 0),
      citizens: rolesMap[ROLES.USER] || 0,
      issuers: rolesMap[ROLES.ISSUER] || 0,
      verifiers: rolesMap[ROLES.VERIFIER] || 0,
      admins: rolesMap[ROLES.ADMIN] || 0,
    },
    issuerApprovals: {
      pending: issuerMap[ISSUER_APPROVAL_STATUS.PENDING] || 0,
      approved: issuerMap[ISSUER_APPROVAL_STATUS.APPROVED] || 0,
      rejected: issuerMap[ISSUER_APPROVAL_STATUS.REJECTED] || 0,
    },
    documents: {
      active: totalDocuments,
      anchoredOnChain: anchoredDocuments,
    },
    credentials: {
      total: Object.values(credMap).reduce((sum, n) => sum + n, 0),
      active: credMap[CREDENTIAL_STATUS.ACTIVE] || 0,
      revoked: credMap[CREDENTIAL_STATUS.REVOKED] || 0,
      expired: credMap[CREDENTIAL_STATUS.EXPIRED] || 0,
    },
    consents: {
      active: activeConsents,
    },
    verificationRequests: {
      pending: reqMap[REQUEST_STATUS.PENDING] || 0,
      approved: reqMap[REQUEST_STATUS.APPROVED] || 0,
      rejected: reqMap[REQUEST_STATUS.REJECTED] || 0,
    },
    documentRequests: {
      total: Object.values(docReqMap).reduce((sum, n) => sum + n, 0),
      pending: docReqMap[DOCUMENT_REQUEST_STATUS.PENDING] || 0,
      underReview: docReqMap[DOCUMENT_REQUEST_STATUS.UNDER_REVIEW] || 0,
      additionalInfoRequired: docReqMap[DOCUMENT_REQUEST_STATUS.ADDITIONAL_INFO_REQUIRED] || 0,
      approved: docReqMap[DOCUMENT_REQUEST_STATUS.APPROVED] || 0,
      rejected: docReqMap[DOCUMENT_REQUEST_STATUS.REJECTED] || 0,
      issued: docReqMap[DOCUMENT_REQUEST_STATUS.ISSUED] || 0,
      cancelled: docReqMap[DOCUMENT_REQUEST_STATUS.CANCELLED] || 0,
    },
    zkpVerifications: {
      total: zkpTotal,
      valid: zkpValid,
      failed: Math.max(0, zkpTotal - zkpValid),
    },
    security: {
      suspiciousFailures24h,
    },
  };
}

async function listUsers({
  page = 1,
  limit = 20,
  role,
  search,
  isActive,
  issuerApprovalStatus,
}) {
  const filter = {};
  if (role) filter.role = role;
  if (isActive === 'true') filter.isActive = true;
  if (isActive === 'false') filter.isActive = false;
  if (issuerApprovalStatus) filter.issuerApprovalStatus = issuerApprovalStatus;
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { fullName: regex },
      { email: regex },
      { institutionName: regex },
      { organizationName: regex },
    ];
  }

  const skip = (page - 1) * limit;
  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  return {
    users,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

async function updateUserStatus({ adminUser, targetUserId, isActive, req = null }) {
  if (adminUser.id === targetUserId && !isActive) {
    throw new ApiError(400, 'Administrators cannot deactivate their own account', 'SELF_DEACTIVATE');
  }

  const user = await User.findById(targetUserId);
  if (!user) {
    throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
  }

  user.isActive = isActive;
  await user.save();

  await recordAudit({
    actor: adminUser,
    action: 'ADMIN_USER_STATUS_UPDATED',
    resourceType: 'USER',
    resourceId: user._id.toString(),
    status: 'SUCCESS',
    metadata: { email: user.email, isActive },
    req,
  });

  return user.toJSON();
}

async function listIssuers({ page = 1, limit = 20, issuerApprovalStatus, search }) {
  const result = await listUsers({
    page,
    limit,
    role: ROLES.ISSUER,
    issuerApprovalStatus,
    search,
  });

  const enrichedIssuers = await Promise.all(
    result.users.map(async (issuerDoc) => {
      const json = issuerDoc.toJSON();
      let onChain = { registered: false, active: false };
      if (json.walletAddress) {
        try {
          onChain = await blockchainService.getIssuerOnChain(json.walletAddress);
        } catch {
          onChain = { registered: false, active: false, rpcError: true };
        }
      }
      return {
        ...json,
        onChain,
      };
    })
  );

  return {
    issuers: enrichedIssuers,
    pagination: result.pagination,
  };
}

async function updateIssuerApproval({ adminUser, issuerId, status, note, req = null }) {
  const issuer = await User.findOne({ _id: issuerId, role: ROLES.ISSUER });
  if (!issuer) {
    throw new ApiError(404, 'Issuer account not found', 'ISSUER_NOT_FOUND');
  }

  issuer.issuerApprovalStatus = status;
  issuer.approvedBy = adminUser.id;
  issuer.approvedAt = new Date();
  issuer.approvalNote = note || null;
  await issuer.save();

  await recordAudit({
    actor: adminUser,
    action: 'ADMIN_ISSUER_APPROVAL_UPDATED',
    resourceType: 'USER',
    resourceId: issuer._id.toString(),
    status: 'SUCCESS',
    metadata: {
      issuerEmail: issuer.email,
      institutionName: issuer.institutionName,
      approvalStatus: status,
      note: issuer.approvalNote,
    },
    req,
  });

  await createNotification({
    recipientId: issuer._id,
    type: status === ISSUER_APPROVAL_STATUS.APPROVED ? 'ISSUER_APPROVED' : 'ISSUER_REJECTED',
    title:
      status === ISSUER_APPROVAL_STATUS.APPROVED
        ? 'Issuer Application Approved'
        : 'Issuer Application Declined',
    message:
      status === ISSUER_APPROVAL_STATUS.APPROVED
        ? `Your institution (${issuer.institutionName}) was approved by platform administration.`
        : `Your institution (${issuer.institutionName}) was declined.${note ? ` Note: ${note}` : ''}`,
    resourceType: 'USER',
    resourceId: issuer._id.toString(),
  });

  return issuer.toJSON();
}

async function listAllCredentials({ page = 1, limit = 20, status, credentialType, search }) {
  const filter = {};
  if (status) filter.status = status;
  if (credentialType) filter.credentialType = credentialType;
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ title: regex }, { issuerName: regex }, { commitment: regex }];
  }

  const skip = (page - 1) * limit;
  const [credentials, total] = await Promise.all([
    Credential.find(filter)
      .populate('subjectId', 'fullName email')
      .populate('issuerId', 'fullName email institutionName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Credential.countDocuments(filter),
  ]);

  return {
    credentials,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

async function listBlockchainTransactions({ page = 1, limit = 25 }) {
  const filter = { txHash: { $ne: null } };
  const skip = (page - 1) * limit;

  const [transactions, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    AuditLog.countDocuments(filter),
  ]);

  return {
    transactions,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

async function listSuspiciousActivity({ page = 1, limit = 25 }) {
  const filter = { status: 'FAILURE' };
  const skip = (page - 1) * limit;

  const [events, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    AuditLog.countDocuments(filter),
  ]);

  return {
    events,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

async function getSystemConfig() {
  const blockchain = await blockchainService.getBlockchainHealth();
  let ipfsReachable = false;
  try {
    const res = await fetch(`${env.IPFS_API_URL.replace(/\/$/, '')}/api/v0/version`, {
      method: 'POST',
    });
    ipfsReachable = res.ok;
  } catch {
    ipfsReachable = false;
  }

  return {
    environment: env.NODE_ENV,
    port: env.PORT,
    corsOrigins: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
    ipfs: {
      apiUrl: env.IPFS_API_URL,
      connected: ipfsReachable,
    },
    blockchain,
    circuits: zkpService.getAvailableCircuits(),
    security: {
      jwtConfigured: true,
      envelopeEncryptionAlgorithm: 'AES-256-GCM',
      rateLimitingEnabled: env.NODE_ENV !== 'test',
      nosqlSanitizationEnabled: true,
    },
  };
}

module.exports = {
  getPlatformAnalytics,
  listUsers,
  updateUserStatus,
  listIssuers,
  updateIssuerApproval,
  listAllCredentials,
  listBlockchainTransactions,
  listSuspiciousActivity,
  getSystemConfig,
};
