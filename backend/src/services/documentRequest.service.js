'use strict';

const crypto = require('crypto');
const mongoose = require('mongoose');
const env = require('../config/env');
const { User, ROLES, ISSUER_APPROVAL_STATUS } = require('../models/User');
const { Document, DOCUMENT_STATUS, DOCUMENT_SOURCES } = require('../models/Document');
const { Credential, CREDENTIAL_TYPES } = require('../models/Credential');
const {
  DocumentRequest,
  DOCUMENT_REQUEST_STATUS,
} = require('../models/DocumentRequest');
const credentialService = require('./credential.service');
const blockchainService = require('./blockchain.service');
const cryptoService = require('./crypto.service');
const ipfsService = require('./ipfs.service');
const { createNotification } = require('./notification.service');
const { recordAudit } = require('./audit.service');
const { generateOfficialCertificatePdf } = require('../utils/certificatePdf');
const { sha256Buffer } = require('../utils/hash');
const ApiError = require('../utils/ApiError');

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeLookupValue(value) {
  return String(value ?? '').trim().toLowerCase();
}

function hmacLookupValue(value) {
  const normalized = normalizeLookupValue(value);
  if (normalized.length < 2) return null;
  return crypto
    .createHmac('sha256', env.MASTER_ENCRYPTION_KEY)
    .update(normalized)
    .digest('hex');
}

function buildLookupHashes(identificationDetails = {}) {
  const hashes = new Set();
  for (const val of Object.values(identificationDetails || {})) {
    const hash = hmacLookupValue(val);
    if (hash) hashes.add(hash);
  }
  return Array.from(hashes);
}

function buildPrimaryIdentifierMasked(identificationDetails = {}) {
  const priorityKeys = [
    'rollNumber',
    'registrationNumber',
    'enrollmentNumber',
    'studentId',
    'employeeId',
    'documentReferenceNumber',
    'utilityAccountNumber',
  ];

  let candidate = '';
  for (const key of priorityKeys) {
    const val = String(identificationDetails?.[key] ?? '').trim();
    if (val) {
      candidate = val;
      break;
    }
  }
  if (!candidate) {
    for (const val of Object.values(identificationDetails || {})) {
      const str = String(val ?? '').trim();
      if (str) {
        candidate = str;
        break;
      }
    }
  }
  if (!candidate) return '';
  if (candidate.length <= 4) {
    return `${'*'.repeat(Math.max(1, candidate.length - 1))}${candidate.slice(-1)}`;
  }
  return `${'*'.repeat(candidate.length - 4)}${candidate.slice(-4)}`;
}

function generateRequestCode() {
  const year = new Date().getUTCFullYear();
  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `DOCREQ-${year}-${suffix}`;
}

function encryptDetailsPayload(requestId, identificationDetails, supportingInformation) {
  const plaintext = Buffer.from(
    JSON.stringify({
      identificationDetails: identificationDetails || {},
      supportingInformation: supportingInformation || {},
    }),
    'utf8'
  );
  const encrypted = cryptoService.encryptBuffer(plaintext, requestId);
  return {
    ciphertext: encrypted.ciphertext.toString('base64'),
    encryption: encrypted.encryption,
  };
}

function decryptDetailsPayload(doc) {
  if (!doc?.encryptedDetails) {
    return { identificationDetails: {}, supportingInformation: {} };
  }
  const buf = cryptoService.decryptBuffer(
    Buffer.from(doc.encryptedDetails.ciphertext, 'base64'),
    doc.encryptedDetails.encryption,
    doc.requestId
  );
  return JSON.parse(buf.toString('utf8'));
}

function formatPopulatedUser(userDoc) {
  if (!userDoc || typeof userDoc !== 'object' || !userDoc._id) return null;
  return {
    id: userDoc._id.toString(),
    fullName: userDoc.fullName,
    email: userDoc.email,
    walletAddress: userDoc.walletAddress || null,
    institutionName: userDoc.institutionName || null,
    institutionRegistrationId: userDoc.institutionRegistrationId || null,
    institutionType: userDoc.institutionType || null,
    authorizedDocumentTypes:
      Array.isArray(userDoc.authorizedDocumentTypes) && userDoc.authorizedDocumentTypes.length > 0
        ? userDoc.authorizedDocumentTypes
        : CREDENTIAL_TYPES,
  };
}

function toSafeRequestDto(doc, decrypted = null) {
  const json = doc.toJSON ? doc.toJSON() : { ...doc };
  const details = decrypted || { identificationDetails: {}, supportingInformation: {} };

  const holderObj = doc.holderId && doc.holderId._id ? formatPopulatedUser(doc.holderId) : null;
  const issuerObj = doc.issuerId && doc.issuerId._id ? formatPopulatedUser(doc.issuerId) : null;

  return {
    ...json,
    holderId: holderObj ? holderObj.id : String(json.holderId),
    issuerId: issuerObj ? issuerObj.id : String(json.issuerId),
    holder: holderObj,
    issuer: issuerObj,
    issuedCredential:
      doc.issuedCredentialId && doc.issuedCredentialId._id
        ? doc.issuedCredentialId.toJSON()
        : null,
    issuedDocument:
      doc.issuedDocumentId && doc.issuedDocumentId._id ? doc.issuedDocumentId.toJSON() : null,
    issuedCredentialId:
      doc.issuedCredentialId && doc.issuedCredentialId._id
        ? doc.issuedCredentialId._id.toString()
        : json.issuedCredentialId
          ? String(json.issuedCredentialId)
          : null,
    issuedDocumentId:
      doc.issuedDocumentId && doc.issuedDocumentId._id
        ? doc.issuedDocumentId._id.toString()
        : json.issuedDocumentId
          ? String(json.issuedDocumentId)
          : null,
    identificationDetails: details.identificationDetails || {},
    supportingInformation: details.supportingInformation || {},
  };
}

function applyRequestPopulates(query) {
  return query
    .populate(
      'holderId',
      'fullName email walletAddress'
    )
    .populate(
      'issuerId',
      'fullName email walletAddress institutionName institutionRegistrationId institutionType authorizedDocumentTypes'
    )
    .populate(
      'issuedCredentialId',
      'title credentialType status verificationRef commitment issuanceTxHash issuedAt'
    )
    .populate('issuedDocumentId', 'title source ipfsCid fileHash');
}

function assertRequestPartyAccess(doc, user) {
  if (!doc) {
    throw new ApiError(404, 'Document request not found', 'DOCUMENT_REQUEST_NOT_FOUND');
  }
  const holderId = doc.holderId?._id ? doc.holderId._id.toString() : doc.holderId.toString();
  const issuerId = doc.issuerId?._id ? doc.issuerId._id.toString() : doc.issuerId.toString();

  if (user.role === ROLES.USER && holderId !== user.id) {
    throw new ApiError(
      403,
      'Holders can only access their own document requests',
      'FORBIDDEN_DOCUMENT_REQUEST'
    );
  }
  if (user.role === ROLES.ISSUER && issuerId !== user.id) {
    throw new ApiError(
      403,
      'Issuers can only access document requests addressed to their institution',
      'FORBIDDEN_DOCUMENT_REQUEST'
    );
  }
  if (user.role !== ROLES.USER && user.role !== ROLES.ISSUER) {
    throw new ApiError(403, 'Access denied to document request details', 'FORBIDDEN_DOCUMENT_REQUEST');
  }
}

async function listAuthorizedIssuers({
  search,
  documentType,
  institutionType,
  page = 1,
  limit = 20,
}) {
  const filter = {
    role: ROLES.ISSUER,
    isActive: true,
    walletAddress: { $exists: true, $ne: null },
    issuerApprovalStatus: { $ne: ISSUER_APPROVAL_STATUS.REJECTED },
  };

  if (institutionType) {
    filter.institutionType = institutionType;
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { institutionName: regex },
      { institutionRegistrationId: regex },
      { fullName: regex },
    ];
  }

  const candidates = await User.find(filter)
    .select(
      'fullName institutionName institutionRegistrationId institutionType authorizedDocumentTypes walletAddress issuerApprovalStatus bio'
    )
    .sort({ institutionName: 1, createdAt: -1 });

  const eligible = [];
  for (const issuer of candidates) {
    if (!issuer.walletAddress) continue;

    let authorized = false;
    try {
      authorized = await blockchainService.isAuthorizedIssuer(issuer.walletAddress);
    } catch {
      authorized = false;
    }
    if (!authorized) continue;

    if (issuer.issuerApprovalStatus === ISSUER_APPROVAL_STATUS.PENDING) {
      await User.findByIdAndUpdate(issuer._id, {
        $set: { issuerApprovalStatus: ISSUER_APPROVAL_STATUS.APPROVED },
      });
    }

    const supportedTypes =
      Array.isArray(issuer.authorizedDocumentTypes) && issuer.authorizedDocumentTypes.length > 0
        ? issuer.authorizedDocumentTypes
        : CREDENTIAL_TYPES;

    if (documentType && !supportedTypes.includes(documentType)) {
      continue;
    }

    eligible.push({
      id: issuer._id.toString(),
      institutionName: issuer.institutionName || issuer.fullName,
      institutionRegistrationId: issuer.institutionRegistrationId || null,
      institutionType: issuer.institutionType || 'ORGANIZATION',
      authorizedDocumentTypes: supportedTypes,
      walletAddress: issuer.walletAddress,
      contactName: issuer.fullName,
      bio: issuer.bio || '',
      onChainAuthorized: true,
    });
  }

  const total = eligible.length;
  const start = (page - 1) * limit;
  const paginated = eligible.slice(start, start + limit);

  return {
    issuers: paginated,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

async function getRequestStats(user) {
  const matchField = user.role === ROLES.ISSUER ? 'issuerId' : 'holderId';
  const rows = await DocumentRequest.aggregate([
    { $match: { [matchField]: new mongoose.Types.ObjectId(String(user._id || user.id)) } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);

  const byStatus = {};
  for (const status of Object.values(DOCUMENT_REQUEST_STATUS)) {
    byStatus[status] = 0;
  }
  for (const row of rows) {
    byStatus[row._id] = row.count;
  }

  const total = Object.values(byStatus).reduce((sum, n) => sum + n, 0);
  return {
    total,
    pending: byStatus.PENDING,
    underReview: byStatus.UNDER_REVIEW,
    additionalInfoRequired: byStatus.ADDITIONAL_INFO_REQUIRED,
    approved: byStatus.APPROVED,
    rejected: byStatus.REJECTED,
    issued: byStatus.ISSUED,
    cancelled: byStatus.CANCELLED,
    byStatus,
  };
}

async function createDocumentRequest({ holderUser, payload, req = null }) {
  const issuerUser = await User.findOne({
    _id: payload.issuerId,
    role: ROLES.ISSUER,
    isActive: true,
  });

  if (!issuerUser) {
    throw new ApiError(404, 'Selected authorized issuer was not found', 'ISSUER_NOT_FOUND');
  }

  await credentialService.assertAuthorizedIssuer(issuerUser);

  const supportedTypes =
    Array.isArray(issuerUser.authorizedDocumentTypes) &&
    issuerUser.authorizedDocumentTypes.length > 0
      ? issuerUser.authorizedDocumentTypes
      : CREDENTIAL_TYPES;

  if (!supportedTypes.includes(payload.documentType)) {
    throw new ApiError(
      400,
      `${issuerUser.institutionName || issuerUser.fullName} does not issue ${payload.documentType} credentials`,
      'UNSUPPORTED_DOCUMENT_TYPE'
    );
  }

  const requestId = generateRequestCode();
  const encryptedDetails = encryptDetailsPayload(
    requestId,
    payload.identificationDetails,
    payload.supportingInformation
  );
  const lookupHashes = buildLookupHashes(payload.identificationDetails);
  const primaryIdentifierMasked = buildPrimaryIdentifierMasked(payload.identificationDetails);

  const created = await DocumentRequest.create({
    requestId,
    holderId: holderUser.id,
    issuerId: issuerUser._id,
    documentCategory: payload.documentCategory,
    documentType: payload.documentType,
    encryptedDetails,
    primaryIdentifierMasked,
    lookupHashes,
    description: payload.description || '',
    status: DOCUMENT_REQUEST_STATUS.PENDING,
    statusHistory: [
      {
        status: DOCUMENT_REQUEST_STATUS.PENDING,
        changedBy: holderUser.id,
        changedByRole: holderUser.role,
        remark: 'Document request submitted by holder.',
        timestamp: new Date(),
      },
    ],
  });

  await Promise.all([
    createNotification({
      recipientId: holderUser.id,
      type: 'DOC_REQUEST_SUBMITTED',
      title: 'Document Request Submitted',
      message: `Your ${payload.documentType} request (${requestId}) was sent to ${issuerUser.institutionName || issuerUser.fullName}.`,
      resourceType: 'DOCUMENT_REQUEST',
      resourceId: created._id.toString(),
    }),
    createNotification({
      recipientId: issuerUser._id,
      type: 'DOC_REQUEST_RECEIVED',
      title: 'New Incoming Document Request',
      message: `${holderUser.fullName} requested a ${payload.documentType} (${requestId}).`,
      resourceType: 'DOCUMENT_REQUEST',
      resourceId: created._id.toString(),
    }),
  ]);

  await recordAudit({
    actor: holderUser,
    action: 'DOCUMENT_REQUEST_CREATED',
    resourceType: 'DOCUMENT_REQUEST',
    resourceId: created._id.toString(),
    status: 'SUCCESS',
    metadata: {
      requestId,
      issuerId: issuerUser._id.toString(),
      documentCategory: payload.documentCategory,
      documentType: payload.documentType,
      primaryIdentifierMasked,
    },
    req,
  });

  const hydrated = await applyRequestPopulates(
    DocumentRequest.findById(created._id).select('+encryptedDetails')
  );
  return toSafeRequestDto(hydrated, decryptDetailsPayload(hydrated));
}

async function listDocumentRequests({
  user,
  status,
  documentType,
  documentCategory,
  search,
  page = 1,
  limit = 20,
}) {
  const filter = {};
  if (user.role === ROLES.USER) {
    filter.holderId = user.id;
  } else if (user.role === ROLES.ISSUER) {
    filter.issuerId = user.id;
  } else {
    throw new ApiError(403, 'Role cannot list document requests', 'FORBIDDEN');
  }

  if (status) filter.status = status;
  if (documentType) filter.documentType = documentType;
  if (documentCategory) filter.documentCategory = documentCategory;

  if (search) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    const lookupHash = hmacLookupValue(search);
    filter.$or = lookupHash
      ? [{ requestId: regex }, { lookupHashes: lookupHash }]
      : [{ requestId: regex }];
  }

  const skip = (page - 1) * limit;
  const [docs, total] = await Promise.all([
    applyRequestPopulates(
      DocumentRequest.find(filter)
        .select('+encryptedDetails')
        .sort({ updatedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
    ),
    DocumentRequest.countDocuments(filter),
  ]);

  const requests = docs.map((doc) => toSafeRequestDto(doc, decryptDetailsPayload(doc)));

  return {
    requests,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

async function getDocumentRequestById({ user, id }) {
  const doc = await applyRequestPopulates(
    DocumentRequest.findById(id).select('+encryptedDetails')
  );
  assertRequestPartyAccess(doc, user);
  return toSafeRequestDto(doc, decryptDetailsPayload(doc));
}

async function cancelDocumentRequest({ holderUser, id, reason, req = null }) {
  const doc = await DocumentRequest.findById(id).select('+encryptedDetails');
  assertRequestPartyAccess(doc, holderUser);

  if (
    ![
      DOCUMENT_REQUEST_STATUS.PENDING,
      DOCUMENT_REQUEST_STATUS.ADDITIONAL_INFO_REQUIRED,
    ].includes(doc.status)
  ) {
    throw new ApiError(
      409,
      `Cannot cancel a request that is currently ${doc.status}`,
      'INVALID_STATE_TRANSITION'
    );
  }

  const remark = reason || 'Cancelled by holder.';
  doc.status = DOCUMENT_REQUEST_STATUS.CANCELLED;
  doc.cancelledAt = new Date();
  doc.statusHistory.push({
    status: DOCUMENT_REQUEST_STATUS.CANCELLED,
    changedBy: holderUser.id,
    changedByRole: holderUser.role,
    remark,
    timestamp: new Date(),
  });
  await doc.save();

  await createNotification({
    recipientId: doc.issuerId,
    type: 'DOC_REQUEST_CANCELLED',
    title: 'Document Request Cancelled',
    message: `Holder ${holderUser.fullName} cancelled request ${doc.requestId}.`,
    resourceType: 'DOCUMENT_REQUEST',
    resourceId: doc._id.toString(),
  });

  await recordAudit({
    actor: holderUser,
    action: 'DOCUMENT_REQUEST_CANCELLED',
    resourceType: 'DOCUMENT_REQUEST',
    resourceId: doc._id.toString(),
    status: 'SUCCESS',
    metadata: { requestId: doc.requestId },
    req,
  });

  const hydrated = await applyRequestPopulates(
    DocumentRequest.findById(doc._id).select('+encryptedDetails')
  );
  return toSafeRequestDto(hydrated, decryptDetailsPayload(hydrated));
}

async function respondToAdditionalInfo({ holderUser, id, payload, req = null }) {
  const doc = await DocumentRequest.findById(id).select('+encryptedDetails');
  assertRequestPartyAccess(doc, holderUser);

  if (doc.status !== DOCUMENT_REQUEST_STATUS.ADDITIONAL_INFO_REQUIRED) {
    throw new ApiError(
      409,
      'You can only resubmit details when additional information is requested',
      'INVALID_STATE_TRANSITION'
    );
  }

  const existingDetails = decryptDetailsPayload(doc);
  const mergedIdentification = {
    ...existingDetails.identificationDetails,
    ...(payload.identificationDetails || {}),
  };
  const mergedSupporting = {
    ...existingDetails.supportingInformation,
    ...(payload.supportingInformation || {}),
  };

  doc.encryptedDetails = encryptDetailsPayload(
    doc.requestId,
    mergedIdentification,
    mergedSupporting
  );
  doc.lookupHashes = buildLookupHashes(mergedIdentification);
  doc.primaryIdentifierMasked = buildPrimaryIdentifierMasked(mergedIdentification);
  if (payload.description !== undefined) {
    doc.description = payload.description;
  }
  doc.holderResponseNote = payload.holderResponseNote;
  doc.status = DOCUMENT_REQUEST_STATUS.UNDER_REVIEW;
  doc.statusHistory.push({
    status: DOCUMENT_REQUEST_STATUS.UNDER_REVIEW,
    changedBy: holderUser.id,
    changedByRole: holderUser.role,
    remark: `Holder resubmitted details: ${payload.holderResponseNote}`,
    timestamp: new Date(),
  });
  await doc.save();

  await createNotification({
    recipientId: doc.issuerId,
    type: 'DOC_REQUEST_INFO_SUBMITTED',
    title: 'Additional Information Provided',
    message: `Holder ${holderUser.fullName} responded with updated details for request ${doc.requestId}.`,
    resourceType: 'DOCUMENT_REQUEST',
    resourceId: doc._id.toString(),
  });

  await recordAudit({
    actor: holderUser,
    action: 'DOCUMENT_REQUEST_INFO_SUBMITTED',
    resourceType: 'DOCUMENT_REQUEST',
    resourceId: doc._id.toString(),
    status: 'SUCCESS',
    metadata: { requestId: doc.requestId },
    req,
  });

  const hydrated = await applyRequestPopulates(
    DocumentRequest.findById(doc._id).select('+encryptedDetails')
  );
  return toSafeRequestDto(hydrated, {
    identificationDetails: mergedIdentification,
    supportingInformation: mergedSupporting,
  });
}

async function assignPersonnel({ issuerUser, id, payload, req = null }) {
  await credentialService.assertAuthorizedIssuer(issuerUser);

  const doc = await DocumentRequest.findById(id).select('+encryptedDetails');
  assertRequestPartyAccess(doc, issuerUser);

  if (
    [
      DOCUMENT_REQUEST_STATUS.ISSUED,
      DOCUMENT_REQUEST_STATUS.REJECTED,
      DOCUMENT_REQUEST_STATUS.CANCELLED,
    ].includes(doc.status)
  ) {
    throw new ApiError(
      409,
      `Cannot assign personnel to a finalized (${doc.status}) request`,
      'REQUEST_ALREADY_FINALIZED'
    );
  }

  doc.assignedPersonnel = {
    name: payload.name,
    email: payload.email,
    roleTitle: payload.roleTitle || 'Verification Officer',
    assignedAt: new Date(),
  };

  if (doc.status === DOCUMENT_REQUEST_STATUS.PENDING) {
    doc.status = DOCUMENT_REQUEST_STATUS.UNDER_REVIEW;
  }

  doc.statusHistory.push({
    status: doc.status,
    changedBy: issuerUser.id,
    changedByRole: issuerUser.role,
    remark: `Assigned to ${payload.name} (${payload.email}).`,
    timestamp: new Date(),
  });
  await doc.save();

  await recordAudit({
    actor: issuerUser,
    action: 'DOCUMENT_REQUEST_ASSIGNED',
    resourceType: 'DOCUMENT_REQUEST',
    resourceId: doc._id.toString(),
    status: 'SUCCESS',
    metadata: {
      requestId: doc.requestId,
      officerEmail: payload.email,
    },
    req,
  });

  const hydrated = await applyRequestPopulates(
    DocumentRequest.findById(doc._id).select('+encryptedDetails')
  );
  return toSafeRequestDto(hydrated, decryptDetailsPayload(hydrated));
}

async function reviewDocumentRequest({ issuerUser, id, payload, req = null }) {
  await credentialService.assertAuthorizedIssuer(issuerUser);

  const doc = await DocumentRequest.findById(id).select('+encryptedDetails');
  assertRequestPartyAccess(doc, issuerUser);

  if (doc.status === DOCUMENT_REQUEST_STATUS.ISSUED) {
    throw new ApiError(
      409,
      'Cannot modify a request after its credential has been issued',
      'REQUEST_IMMUTABLE'
    );
  }
  if (
    doc.status === DOCUMENT_REQUEST_STATUS.CANCELLED ||
    doc.status === DOCUMENT_REQUEST_STATUS.REJECTED
  ) {
    throw new ApiError(
      409,
      `Cannot update request status after it is ${doc.status}`,
      'REQUEST_ALREADY_FINALIZED'
    );
  }

  doc.status = payload.status;
  doc.reviewedAt = new Date();
  if (payload.issuerRemarks !== undefined) {
    doc.issuerRemarks = payload.issuerRemarks;
  }
  if (payload.additionalInfoRequested !== undefined) {
    doc.additionalInfoRequested = payload.additionalInfoRequested;
  }

  if (payload.status === DOCUMENT_REQUEST_STATUS.APPROVED) {
    doc.verificationChecklist = {
      recordsChecked: true,
      identityConfirmed: true,
      verifiedBy: payload.verifiedBy || doc.assignedPersonnel?.name || issuerUser.fullName,
      verifiedAt: new Date(),
      notes: payload.verificationNotes || payload.issuerRemarks || 'Institutional records verified.',
    };
  }

  const historyRemark =
    payload.additionalInfoRequested ||
    payload.issuerRemarks ||
    `Status updated to ${payload.status} by issuer.`;

  doc.statusHistory.push({
    status: payload.status,
    changedBy: issuerUser.id,
    changedByRole: issuerUser.role,
    remark: historyRemark,
    timestamp: new Date(),
  });
  await doc.save();

  const issuerLabel = issuerUser.institutionName || issuerUser.fullName;
  const notificationByStatus = {
    [DOCUMENT_REQUEST_STATUS.UNDER_REVIEW]: {
      type: 'DOC_REQUEST_UNDER_REVIEW',
      title: 'Document Request Under Review',
      message: `${issuerLabel} is now reviewing your request ${doc.requestId}.`,
    },
    [DOCUMENT_REQUEST_STATUS.ADDITIONAL_INFO_REQUIRED]: {
      type: 'DOC_REQUEST_INFO_REQUIRED',
      title: 'Additional Information Required',
      message: `${issuerLabel} requested more information for ${doc.requestId}: ${doc.additionalInfoRequested || doc.issuerRemarks}`,
    },
    [DOCUMENT_REQUEST_STATUS.APPROVED]: {
      type: 'DOC_REQUEST_APPROVED',
      title: 'Document Request Approved',
      message: `${issuerLabel} verified and approved request ${doc.requestId}. Credential issuance is next.`,
    },
    [DOCUMENT_REQUEST_STATUS.REJECTED]: {
      type: 'DOC_REQUEST_REJECTED',
      title: 'Document Request Rejected',
      message: `${issuerLabel} rejected request ${doc.requestId}. Reason: ${doc.issuerRemarks}`,
    },
  };

  const notif = notificationByStatus[payload.status];
  if (notif) {
    await createNotification({
      recipientId: doc.holderId,
      type: notif.type,
      title: notif.title,
      message: notif.message,
      resourceType: 'DOCUMENT_REQUEST',
      resourceId: doc._id.toString(),
    });
  }

  await recordAudit({
    actor: issuerUser,
    action: `DOCUMENT_REQUEST_${payload.status}`,
    resourceType: 'DOCUMENT_REQUEST',
    resourceId: doc._id.toString(),
    status: 'SUCCESS',
    metadata: {
      requestId: doc.requestId,
      status: payload.status,
      verifiedManually: payload.status === DOCUMENT_REQUEST_STATUS.APPROVED,
    },
    req,
  });

  const hydrated = await applyRequestPopulates(
    DocumentRequest.findById(doc._id).select('+encryptedDetails')
  );
  return toSafeRequestDto(hydrated, decryptDetailsPayload(hydrated));
}

async function prepareRequestIssuance({ issuerUser, id, payload }) {
  await credentialService.assertAuthorizedIssuer(issuerUser);

  const doc = await DocumentRequest.findById(id).select('+encryptedDetails');
  assertRequestPartyAccess(doc, issuerUser);

  if (doc.status === DOCUMENT_REQUEST_STATUS.ISSUED || doc.issuedCredentialId) {
    throw new ApiError(
      409,
      'A credential has already been issued for this request',
      'REQUEST_ALREADY_ISSUED'
    );
  }
  if (doc.status !== DOCUMENT_REQUEST_STATUS.APPROVED) {
    throw new ApiError(
      400,
      'Verify and approve the document request before preparing credential issuance',
      'REQUEST_NOT_APPROVED'
    );
  }

  const holder = await User.findOne({ _id: doc.holderId, role: ROLES.USER, isActive: true });
  if (!holder) {
    throw new ApiError(404, 'Holder user account is missing or inactive', 'HOLDER_NOT_FOUND');
  }

  return credentialService.buildPreparedItem({
    subjectEmail: holder.email,
    credentialType: doc.documentType,
    title: payload.title,
    attributes: payload.attributes,
    expiresAt: payload.expiresAt,
    linkedDocumentId: null,
  });
}

async function finalizeRequestIssuance({ issuerUser, id, payload, file = null, req = null }) {
  await credentialService.assertAuthorizedIssuer(issuerUser);

  const doc = await DocumentRequest.findById(id).select('+encryptedDetails');
  assertRequestPartyAccess(doc, issuerUser);

  if (doc.status === DOCUMENT_REQUEST_STATUS.ISSUED || doc.issuedCredentialId) {
    throw new ApiError(
      409,
      'A credential has already been issued for this request',
      'REQUEST_ALREADY_ISSUED'
    );
  }
  if (doc.status !== DOCUMENT_REQUEST_STATUS.APPROVED) {
    throw new ApiError(
      400,
      'Request must be in APPROVED status before finalizing credential issuance',
      'REQUEST_NOT_APPROVED'
    );
  }

  const holder = await User.findOne({ _id: doc.holderId, role: ROLES.USER, isActive: true });
  if (!holder) {
    throw new ApiError(404, 'Holder user account is missing or inactive', 'HOLDER_NOT_FOUND');
  }

  const holderId = holder._id.toString();
  const normalizedItem = {
    ...payload,
    credentialType: doc.documentType,
  };

  const { signaturePayload } = credentialService.assertItemHashesAndSignature({
    item: normalizedItem,
    subjectId: holderId,
    issuerWallet: issuerUser.walletAddress,
  });

  const existing = await Credential.findOne({
    $or: [
      { commitment: payload.commitment.toLowerCase() },
      { issuanceTxHash: payload.txHash.toLowerCase() },
      { documentRequestId: doc._id },
    ],
  });
  if (existing) {
    throw new ApiError(
      409,
      'Credential commitment, transaction hash, or request issuance already exists',
      'CREDENTIAL_EXISTS'
    );
  }

  const txInfo = await blockchainService.verifyIssuanceTx({
    txHash: payload.txHash,
    expectedCommitment: payload.commitment,
    expectedIssuerWallet: issuerUser.walletAddress,
  });

  const issuedAtDate = new Date(txInfo.issuedAtUnix * 1000);
  const issuerDisplayName = issuerUser.institutionName || issuerUser.fullName;

  const docBuffer = file?.buffer
    ? file.buffer
    : generateOfficialCertificatePdf({
        requestId: doc.requestId,
        title: payload.title,
        credentialType: doc.documentType,
        issuerName: issuerDisplayName,
        issuerWallet: issuerUser.walletAddress,
        holderName: holder.fullName,
        holderEmail: holder.email,
        attributes: payload.attributes,
        commitment: payload.commitment,
        issuanceTxHash: payload.txHash,
        issuerSignature: payload.issuerSignature,
        issuedAt: issuedAtDate,
      });

  const originalFilename = file?.originalname || `${doc.requestId.toLowerCase()}-certificate.pdf`;
  const mimeType = file?.mimetype || 'application/pdf';
  const fileHash = sha256Buffer(docBuffer);
  const encryptedFile = cryptoService.encryptBuffer(docBuffer, holderId);
  const ipfsResult = await ipfsService.uploadBuffer(encryptedFile.ciphertext);

  let createdDocument = null;
  let createdCredential = null;

  try {
    createdDocument = await Document.create({
      ownerId: holder._id,
      title: payload.title,
      category: doc.documentCategory,
      description: `Official ${doc.documentType} issued by ${issuerDisplayName} for request ${doc.requestId}.`,
      originalFilename,
      mimeType,
      fileSize: docBuffer.length,
      encryptedSize: encryptedFile.ciphertext.length,
      fileHash,
      ipfsCid: ipfsResult.cid,
      encryption: encryptedFile.encryption,
      anchoredOnChain: true,
      anchorTxHash: payload.txHash.toLowerCase(),
      anchoredAt: issuedAtDate,
      status: DOCUMENT_STATUS.ACTIVE,
      source: DOCUMENT_SOURCES.ISSUER_ISSUED,
      issuerId: issuerUser.id,
      issuerName: issuerDisplayName,
      documentRequestId: doc._id,
    });

    createdCredential = await credentialService.persistCredentialRecord({
      issuerUser,
      subject: holder,
      item: {
        ...normalizedItem,
        linkedDocumentId: createdDocument._id,
      },
      txHash: payload.txHash,
      txInfo,
      signaturePayload,
      documentRequestId: doc._id,
      attachmentMeta: {
        ipfsCid: ipfsResult.cid,
        filename: originalFilename,
        mimeType,
        fileHash,
        encryption: encryptedFile.encryption,
      },
      skipDefaultNotification: true,
    });

    createdDocument.credentialId = createdCredential._id;
    await createdDocument.save();

    doc.status = DOCUMENT_REQUEST_STATUS.ISSUED;
    doc.issuedCredentialId = createdCredential._id;
    doc.issuedDocumentId = createdDocument._id;
    doc.issuedAt = createdCredential.issuedAt;
    doc.statusHistory.push({
      status: DOCUMENT_REQUEST_STATUS.ISSUED,
      changedBy: issuerUser.id,
      changedByRole: issuerUser.role,
      remark: `Issued signed credential & encrypted certificate on-chain (tx ${payload.txHash}).`,
      timestamp: new Date(),
    });
    await doc.save();
  } catch (err) {
    await ipfsService.unpinCid(ipfsResult.cid);
    if (createdCredential?._id) {
      await Credential.findByIdAndDelete(createdCredential._id).catch(() => {});
    }
    if (createdDocument?._id) {
      await Document.findByIdAndDelete(createdDocument._id).catch(() => {});
    }
    throw err;
  }

  await createNotification({
    recipientId: holder._id,
    type: 'DOC_REQUEST_ISSUED',
    title: 'Requested Credential Issued',
    message: `${issuerDisplayName} issued "${payload.title}" for request ${doc.requestId}. It is now available in your Documents Vault and Credentials.`,
    resourceType: 'CREDENTIAL',
    resourceId: createdCredential._id.toString(),
  });

  await recordAudit({
    actor: issuerUser,
    action: 'DOCUMENT_REQUEST_ISSUED',
    resourceType: 'DOCUMENT_REQUEST',
    resourceId: doc._id.toString(),
    status: 'SUCCESS',
    txHash: payload.txHash.toLowerCase(),
    metadata: {
      requestId: doc.requestId,
      credentialId: createdCredential._id.toString(),
      documentId: createdDocument._id.toString(),
      commitment: createdCredential.commitment,
      ipfsCid: ipfsResult.cid,
      holderId,
    },
    req,
  });

  const hydrated = await applyRequestPopulates(
    DocumentRequest.findById(doc._id).select('+encryptedDetails')
  );

  return {
    request: toSafeRequestDto(hydrated, decryptDetailsPayload(hydrated)),
    credential: createdCredential.toJSON(),
    document: createdDocument.toJSON(),
  };
}

module.exports = {
  listAuthorizedIssuers,
  getRequestStats,
  createDocumentRequest,
  listDocumentRequests,
  getDocumentRequestById,
  cancelDocumentRequest,
  respondToAdditionalInfo,
  assignPersonnel,
  reviewDocumentRequest,
  prepareRequestIssuance,
  finalizeRequestIssuance,
};
