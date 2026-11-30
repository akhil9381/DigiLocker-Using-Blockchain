'use strict';

const crypto = require('crypto');
const {
  ConsentShare,
  CONSENT_RESOURCE_TYPES,
  CONSENT_STATUS,
} = require('../models/ConsentShare');
const { User, ROLES } = require('../models/User');
const { Document, DOCUMENT_STATUS } = require('../models/Document');
const { Credential, CREDENTIAL_STATUS } = require('../models/Credential');
const cryptoService = require('./crypto.service');
const ipfsService = require('./ipfs.service');
const blockchainService = require('./blockchain.service');
const { recordAudit } = require('./audit.service');
const { createNotification } = require('./notification.service');
const { sha256Buffer } = require('../utils/hash');
const ApiError = require('../utils/ApiError');

function resolveExpiration({ expiresAt, expiresInHours = 24 }) {
  if (expiresAt) {
    const parsed = new Date(expiresAt);
    if (Number.isNaN(parsed.getTime())) {
      throw new ApiError(400, 'Invalid consent expiration date', 'INVALID_EXPIRY');
    }
    if (parsed.getTime() <= Date.now()) {
      throw new ApiError(400, 'Consent expiration must be in the future', 'INVALID_EXPIRY');
    }
    return parsed;
  }
  return new Date(Date.now() + Number(expiresInHours) * 60 * 60 * 1000);
}

async function syncExpiredGrants(baseFilter = {}) {
  await ConsentShare.updateMany(
    {
      ...baseFilter,
      status: CONSENT_STATUS.ACTIVE,
      $or: [
        { expiresAt: { $lte: new Date() } },
        {
          $and: [
            { maxAccessCount: { $ne: null } },
            { $expr: { $gte: ['$accessCount', '$maxAccessCount'] } },
          ],
        },
      ],
    },
    { $set: { status: CONSENT_STATUS.EXPIRED } }
  );
}

async function assertConsentAccess({ consent, verifierUser, expectedType }) {
  if (!consent) {
    throw new ApiError(404, 'Consent share grant not found', 'CONSENT_NOT_FOUND');
  }
  if (consent.verifierId.toString() !== verifierUser.id) {
    throw new ApiError(403, 'You are not authorized for this consent grant', 'FORBIDDEN_CONSENT');
  }
  if (consent.resourceType !== expectedType) {
    throw new ApiError(
      400,
      `This consent grant is for ${consent.resourceType}, not ${expectedType}`,
      'CONSENT_RESOURCE_MISMATCH'
    );
  }
  if (consent.status === CONSENT_STATUS.REVOKED) {
    throw new ApiError(403, 'User consent has been revoked', 'CONSENT_REVOKED');
  }
  if (consent.maxAccessCount !== null && consent.accessCount >= consent.maxAccessCount) {
    if (consent.status !== CONSENT_STATUS.EXPIRED) {
      consent.status = CONSENT_STATUS.EXPIRED;
      await consent.save();
    }
    throw new ApiError(410, 'Consent maximum access limit reached', 'CONSENT_LIMIT_REACHED');
  }
  if (consent.status === CONSENT_STATUS.EXPIRED || consent.expiresAt <= new Date()) {
    if (consent.status !== CONSENT_STATUS.EXPIRED) {
      consent.status = CONSENT_STATUS.EXPIRED;
      await consent.save();
    }
    throw new ApiError(410, 'User consent grant has expired', 'CONSENT_EXPIRED');
  }
}

async function createConsent({ ownerUser, payload, req = null }) {
  const verifier = await User.findOne({
    email: payload.verifierEmail,
    role: ROLES.VERIFIER,
    isActive: true,
  });
  if (!verifier) {
    throw new ApiError(
      404,
      'Active Verifier account not found for that email address',
      'VERIFIER_NOT_FOUND'
    );
  }

  let documentId = null;
  let credentialId = null;
  let allowedAttributes = [];

  if (payload.resourceType === CONSENT_RESOURCE_TYPES.DOCUMENT) {
    const doc = await Document.findById(payload.documentId);
    if (!doc) {
      throw new ApiError(404, 'Document not found', 'DOCUMENT_NOT_FOUND');
    }
    if (doc.ownerId.toString() !== ownerUser.id) {
      throw new ApiError(403, 'You can only share documents you own', 'FORBIDDEN_DOCUMENT_ACCESS');
    }
    if (doc.status !== DOCUMENT_STATUS.ACTIVE) {
      throw new ApiError(400, 'Archived documents cannot be shared', 'DOCUMENT_ARCHIVED');
    }
    documentId = doc._id;
  } else {
    const cred = await Credential.findById(payload.credentialId);
    if (!cred) {
      throw new ApiError(404, 'Credential not found', 'CREDENTIAL_NOT_FOUND');
    }
    if (cred.subjectId.toString() !== ownerUser.id) {
      throw new ApiError(
        403,
        'You can only share credentials issued to your account',
        'FORBIDDEN_CREDENTIAL'
      );
    }
    if (cred.status !== CREDENTIAL_STATUS.ACTIVE) {
      throw new ApiError(400, 'Only active credentials can be shared', 'CREDENTIAL_INACTIVE');
    }
    credentialId = cred._id;
    allowedAttributes = [...new Set(payload.allowedAttributes || [])].filter(
      (attr) => attr.toLowerCase() !== 'salt'
    );
  }

  const expiresAt = resolveExpiration({
    expiresAt: payload.expiresAt,
    expiresInHours: payload.expiresInHours,
  });

  const shareToken = crypto.randomBytes(24).toString('hex');

  const consent = await ConsentShare.create({
    ownerId: ownerUser.id,
    verifierId: verifier._id,
    resourceType: payload.resourceType,
    documentId,
    credentialId,
    allowedAttributes,
    purpose: payload.purpose,
    shareToken,
    status: CONSENT_STATUS.ACTIVE,
    expiresAt,
    maxAccessCount: payload.maxAccessCount ?? null,
  });

  await recordAudit({
    actor: ownerUser,
    action: 'CONSENT_GRANTED',
    resourceType: 'CONSENT',
    resourceId: consent._id.toString(),
    status: 'SUCCESS',
    metadata: {
      verifierId: verifier._id.toString(),
      verifierEmail: verifier.email,
      resourceType: consent.resourceType,
      documentId: documentId ? documentId.toString() : null,
      credentialId: credentialId ? credentialId.toString() : null,
      allowedAttributes: consent.allowedAttributes,
      expiresAt: consent.expiresAt,
    },
    req,
  });

  await createNotification({
    recipientId: verifier._id,
    type: 'CONSENT_GRANTED',
    title: 'New Consent Share Granted',
    message: `${ownerUser.email} granted you time-bound ${consent.resourceType} access for "${payload.purpose}".`,
    resourceType: 'CONSENT',
    resourceId: consent._id.toString(),
  });

  return ConsentShare.findById(consent._id)
    .populate('ownerId', 'fullName email')
    .populate('verifierId', 'fullName email')
    .populate('documentId', 'title category originalFilename fileSize ipfsCid status')
    .populate('credentialId', 'title credentialType issuerName commitment status');
}

async function listConsents({ user, page = 1, limit = 20, status, resourceType }) {
  const scopeFilter = {};
  if (user.role === ROLES.USER) {
    scopeFilter.ownerId = user.id;
  } else if (user.role === ROLES.VERIFIER) {
    scopeFilter.verifierId = user.id;
  }

  await syncExpiredGrants(scopeFilter);

  const filter = { ...scopeFilter };
  if (status) {
    filter.status = status;
  }
  if (resourceType) {
    filter.resourceType = resourceType;
  }

  const skip = (page - 1) * limit;
  const [consents, total] = await Promise.all([
    ConsentShare.find(filter)
      .populate('ownerId', 'fullName email')
      .populate('verifierId', 'fullName email')
      .populate('documentId', 'title category originalFilename fileSize ipfsCid status')
      .populate('credentialId', 'title credentialType issuerName commitment status')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    ConsentShare.countDocuments(filter),
  ]);

  return {
    consents,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

async function revokeConsent({ ownerUser, consentId, req = null }) {
  const consent = await ConsentShare.findById(consentId);
  if (!consent) {
    throw new ApiError(404, 'Consent share grant not found', 'CONSENT_NOT_FOUND');
  }
  if (consent.ownerId.toString() !== ownerUser.id) {
    throw new ApiError(403, 'Only the resource owner can revoke consent', 'FORBIDDEN_CONSENT');
  }

  if (consent.status !== CONSENT_STATUS.REVOKED) {
    consent.status = CONSENT_STATUS.REVOKED;
    consent.revokedAt = new Date();
    await consent.save();

    await recordAudit({
      actor: ownerUser,
      action: 'CONSENT_REVOKED',
      resourceType: 'CONSENT',
      resourceId: consent._id.toString(),
      status: 'SUCCESS',
      metadata: {
        verifierId: consent.verifierId.toString(),
        resourceType: consent.resourceType,
      },
      req,
    });

    await createNotification({
      recipientId: consent.verifierId,
      type: 'CONSENT_REVOKED',
      title: 'Consent Share Revoked',
      message: `${ownerUser.email} revoked consent access for a shared ${consent.resourceType.toLowerCase()}.`,
      resourceType: 'CONSENT',
      resourceId: consent._id.toString(),
    });
  }

  return consent.toJSON();
}

async function recordConsentAccess(consent) {
  consent.accessCount += 1;
  consent.lastAccessedAt = new Date();
  if (consent.maxAccessCount !== null && consent.accessCount >= consent.maxAccessCount) {
    consent.status = CONSENT_STATUS.EXPIRED;
  }
  await consent.save();
}

async function accessSharedDocument({ verifierUser, consentId, req = null }) {
  const consent = await ConsentShare.findById(consentId);
  await assertConsentAccess({
    consent,
    verifierUser,
    expectedType: CONSENT_RESOURCE_TYPES.DOCUMENT,
  });

  const document = await Document.findById(consent.documentId).select('+encryption');
  if (!document) {
    throw new ApiError(404, 'Shared document no longer exists', 'DOCUMENT_NOT_FOUND');
  }
  if (document.status !== DOCUMENT_STATUS.ACTIVE) {
    throw new ApiError(410, 'Shared document has been archived', 'DOCUMENT_ARCHIVED');
  }

  const ciphertext = await ipfsService.downloadBuffer(document.ipfsCid);
  const plaintext = cryptoService.decryptBuffer(
    ciphertext,
    document.encryption,
    document.ownerId.toString()
  );

  const actualHash = sha256Buffer(plaintext);
  const expectedBuf = Buffer.from(document.fileHash, 'hex');
  const actualBuf = Buffer.from(actualHash, 'hex');

  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    throw new ApiError(500, 'Document integrity verification failed', 'INTEGRITY_MISMATCH');
  }

  await recordConsentAccess(consent);

  await recordAudit({
    actor: verifierUser,
    action: 'CONSENT_DOCUMENT_ACCESSED',
    resourceType: 'CONSENT',
    resourceId: consent._id.toString(),
    status: 'SUCCESS',
    metadata: {
      documentId: document._id.toString(),
      ipfsCid: document.ipfsCid,
      accessCount: consent.accessCount,
    },
    req,
  });

  return {
    buffer: plaintext,
    mimeType: document.mimeType,
    filename: document.originalFilename,
    fileHash: document.fileHash,
    ipfsCid: document.ipfsCid,
  };
}

async function accessSharedCredential({ verifierUser, consentId, req = null }) {
  const consent = await ConsentShare.findById(consentId);
  await assertConsentAccess({
    consent,
    verifierUser,
    expectedType: CONSENT_RESOURCE_TYPES.CREDENTIAL,
  });

  const credential = await Credential.findById(consent.credentialId)
    .select('+encryptedClaims')
    .populate('issuerId', 'fullName institutionName');
  if (!credential) {
    throw new ApiError(404, 'Shared credential no longer exists', 'CREDENTIAL_NOT_FOUND');
  }

  const onChain = await blockchainService.verifyCredentialOnChain(credential.commitment);
  const decryptedBuffer = cryptoService.decryptBuffer(
    Buffer.from(credential.encryptedClaims.ciphertext, 'base64'),
    credential.encryptedClaims.encryption,
    credential.subjectId.toString()
  );
  const claims = JSON.parse(decryptedBuffer.toString('utf8'));

  const allowedSet = new Set(
    (consent.allowedAttributes || []).filter((key) => key.toLowerCase() !== 'salt')
  );
  const disclosedAttributes = {};
  for (const [key, value] of Object.entries(claims.attributes || {})) {
    if (key.toLowerCase() !== 'salt' && allowedSet.has(key)) {
      disclosedAttributes[key] = value;
    }
  }

  await recordConsentAccess(consent);

  await recordAudit({
    actor: verifierUser,
    action: 'CONSENT_CREDENTIAL_ACCESSED',
    resourceType: 'CONSENT',
    resourceId: consent._id.toString(),
    status: 'SUCCESS',
    metadata: {
      credentialId: credential._id.toString(),
      disclosedKeys: Object.keys(disclosedAttributes),
      onChainActive: onChain.active,
      accessCount: consent.accessCount,
    },
    req,
  });

  return {
    consent: consent.toJSON(),
    credential: {
      id: credential._id.toString(),
      title: credential.title,
      credentialType: credential.credentialType,
      issuerName: credential.issuerName,
      issuerWallet: credential.issuerWallet,
      commitment: credential.commitment,
      status: credential.status,
      issuedAt: credential.issuedAt,
      expiresAt: credential.expiresAt,
      revokedAt: credential.revokedAt,
      revocationReason: credential.revocationReason,
    },
    disclosedAttributes,
    onChain,
  };
}

module.exports = {
  createConsent,
  listConsents,
  revokeConsent,
  accessSharedDocument,
  accessSharedCredential,
};
