'use strict';

const crypto = require('crypto');
const mongoose = require('mongoose');
const { ethers } = require('ethers');
const { Credential, CREDENTIAL_STATUS, CREDENTIAL_TYPES } = require('../models/Credential');
const { User, ROLES, ISSUER_APPROVAL_STATUS } = require('../models/User');
const { Document } = require('../models/Document');
const blockchainService = require('./blockchain.service');
const cryptoService = require('./crypto.service');
const ipfsService = require('./ipfs.service');
const { recordAudit } = require('./audit.service');
const { createNotification } = require('./notification.service');
const { computeCredentialCommitment } = require('../utils/zkpCommitment');
const { sha256Buffer } = require('../utils/hash');
const ApiError = require('../utils/ApiError');

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function computeSubjectHash(subjectId) {
  return ethers.keccak256(ethers.toUtf8Bytes(String(subjectId)));
}

function computeSchemaHash(credentialType) {
  return ethers.keccak256(ethers.toUtf8Bytes(credentialType));
}

function buildIssuerSignatureMessage({ commitment, subjectHash, schemaHash, credentialType }) {
  return [
    'DigiLocker-Credential-Attestation:v1',
    `type=${credentialType}`,
    `commitment=${commitment.toLowerCase()}`,
    `subject=${subjectHash.toLowerCase()}`,
    `schema=${schemaHash.toLowerCase()}`,
  ].join('|');
}

function verifyIssuerSignatureRecord(credential) {
  if (!credential?.issuerSignature || !credential?.signaturePayload) {
    return { present: false, valid: false };
  }
  try {
    const recovered = ethers.verifyMessage(credential.signaturePayload, credential.issuerSignature);
    return {
      present: true,
      valid: recovered.toLowerCase() === credential.issuerWallet.toLowerCase(),
    };
  } catch {
    return { present: true, valid: false };
  }
}

function formatZkpInputs(commitmentData) {
  const inputs = {
    commitmentScheme: commitmentData.commitmentScheme,
    primaryValue: commitmentData.primaryValue,
    schemaField: commitmentData.schemaField,
    commitmentDecimal: commitmentData.commitmentDecimal,
  };
  if (commitmentData.commitmentScheme === 'POSEIDON_5_ACADEMIC') {
    inputs.graduationYear = commitmentData.graduationYear;
    inputs.cgpaScaled = commitmentData.cgpaScaled;
    inputs.degreeHashField = commitmentData.degreeHashField;
  }
  return inputs;
}

function parseOptionalFutureExpiry(expiresAt) {
  if (!expiresAt) return { expiresAtDate: null, expiresAtUnix: 0 };
  const date = new Date(expiresAt);
  if (Number.isNaN(date.getTime())) {
    throw new ApiError(400, 'Invalid expiration timestamp', 'INVALID_EXPIRY');
  }
  const unix = Math.floor(date.getTime() / 1000);
  if (unix <= Math.floor(Date.now() / 1000)) {
    throw new ApiError(400, 'Expiration date must be in the future', 'INVALID_EXPIRY');
  }
  return { expiresAtDate: date, expiresAtUnix: unix };
}

async function assertAuthorizedIssuer(issuerUser) {
  if (!issuerUser.walletAddress) {
    throw new ApiError(
      400,
      'Link your Ethereum wallet before issuing credentials',
      'WALLET_NOT_LINKED'
    );
  }
  if (issuerUser.issuerApprovalStatus === ISSUER_APPROVAL_STATUS.REJECTED) {
    throw new ApiError(
      403,
      'Your institution issuer application was rejected by an administrator',
      'ISSUER_APPROVAL_REJECTED'
    );
  }

  const authorized = await blockchainService.isAuthorizedIssuer(issuerUser.walletAddress);
  if (!authorized) {
    throw new ApiError(
      403,
      'Your linked Ethereum wallet is not authorized on IssuerRegistry',
      'UNAUTHORIZED_ONCHAIN_ISSUER'
    );
  }

  if (issuerUser.issuerApprovalStatus === ISSUER_APPROVAL_STATUS.PENDING) {
    await User.findByIdAndUpdate(issuerUser.id, {
      $set: { issuerApprovalStatus: ISSUER_APPROVAL_STATUS.APPROVED },
    });
    issuerUser.issuerApprovalStatus = ISSUER_APPROVAL_STATUS.APPROVED;
  }
}

async function getIssuerStatus(issuerUser) {
  const approvalStatus = issuerUser.issuerApprovalStatus || ISSUER_APPROVAL_STATUS.PENDING;
  if (!issuerUser.walletAddress) {
    return {
      walletLinked: false,
      walletAddress: null,
      authorized: false,
      approvalStatus,
      onChain: null,
    };
  }
  const onChain = await blockchainService.getIssuerOnChain(issuerUser.walletAddress);
  return {
    walletLinked: true,
    walletAddress: issuerUser.walletAddress,
    authorized: Boolean(onChain.active) && approvalStatus !== ISSUER_APPROVAL_STATUS.REJECTED,
    approvalStatus,
    onChain,
  };
}

async function searchStudents({ search, page = 1, limit = 20 }) {
  const filter = { role: ROLES.USER, isActive: true };
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ fullName: regex }, { email: regex }];
  }

  const skip = (page - 1) * limit;
  const [students, total] = await Promise.all([
    User.find(filter)
      .select('fullName email walletAddress createdAt')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    User.countDocuments(filter),
  ]);

  return {
    students,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

async function getIssuerAnalytics(issuerUser) {
  const issuerObjectId = new mongoose.Types.ObjectId(String(issuerUser._id || issuerUser.id));
  const [statusAgg, typeAgg, statusInfo] = await Promise.all([
    Credential.aggregate([
      { $match: { issuerId: issuerObjectId } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Credential.aggregate([
      { $match: { issuerId: issuerObjectId } },
      { $group: { _id: '$credentialType', count: { $sum: 1 } } },
    ]),
    getIssuerStatus(issuerUser),
  ]);

  const counts = { ACTIVE: 0, REVOKED: 0, EXPIRED: 0 };
  for (const row of statusAgg) {
    counts[row._id] = row.count;
  }

  const byType = {};
  for (const type of CREDENTIAL_TYPES) {
    byType[type] = 0;
  }
  for (const row of typeAgg) {
    byType[row._id] = row.count;
  }

  return {
    totalIssued: counts.ACTIVE + counts.REVOKED + counts.EXPIRED,
    activeCount: counts.ACTIVE,
    revokedCount: counts.REVOKED,
    expiredCount: counts.EXPIRED,
    byType,
    approvalStatus: statusInfo.approvalStatus,
    onChainAuthorized: statusInfo.authorized,
  };
}

async function buildPreparedItem({
  subjectEmail,
  credentialType,
  title,
  attributes,
  expiresAt,
  linkedDocumentId,
}) {
  const subject = await User.findOne({ email: subjectEmail, role: ROLES.USER });
  if (!subject) {
    throw new ApiError(
      404,
      `No Citizen (USER) account found with email ${subjectEmail}`,
      'SUBJECT_NOT_FOUND'
    );
  }

  if (linkedDocumentId) {
    const doc = await Document.findOne({ _id: linkedDocumentId, ownerId: subject._id });
    if (!doc) {
      throw new ApiError(
        404,
        'Linked document not found for this citizen holder',
        'DOCUMENT_NOT_FOUND'
      );
    }
  }

  const { expiresAtUnix } = parseOptionalFutureExpiry(expiresAt);
  const salt = BigInt(`0x${crypto.randomBytes(16).toString('hex')}`).toString();
  const subjectId = subject._id.toString();

  const commitmentData = computeCredentialCommitment({
    credentialType,
    attributes,
    salt,
  });
  const subjectHash = computeSubjectHash(subjectId);
  const schemaHash = computeSchemaHash(credentialType);
  const signatureMessage = buildIssuerSignatureMessage({
    commitment: commitmentData.commitmentBytes32,
    subjectHash,
    schemaHash,
    credentialType,
  });

  return {
    subjectId,
    subjectEmail: subject.email,
    subjectFullName: subject.fullName,
    credentialType,
    title,
    attributes,
    salt,
    commitment: commitmentData.commitmentBytes32,
    subjectHash,
    schemaHash,
    signatureMessage,
    zkpInputs: formatZkpInputs(commitmentData),
    expiresAtUnix,
    linkedDocumentId: linkedDocumentId || null,
  };
}

async function prepareIssuance({ issuerUser, ...item }) {
  await assertAuthorizedIssuer(issuerUser);
  return buildPreparedItem(item);
}

async function prepareBulkIssuance({ issuerUser, items }) {
  await assertAuthorizedIssuer(issuerUser);
  const preparedItems = [];
  for (const item of items) {
    preparedItems.push(await buildPreparedItem(item));
  }
  return preparedItems;
}

function assertItemHashesAndSignature({ item, subjectId, issuerWallet }) {
  const commitmentData = computeCredentialCommitment({
    credentialType: item.credentialType,
    attributes: item.attributes,
    salt: item.salt,
  });
  const expectedSubjectHash = computeSubjectHash(subjectId);
  const expectedSchemaHash = computeSchemaHash(item.credentialType);

  if (
    commitmentData.commitmentBytes32.toLowerCase() !== item.commitment.toLowerCase() ||
    expectedSubjectHash.toLowerCase() !== item.subjectHash.toLowerCase() ||
    expectedSchemaHash.toLowerCase() !== item.schemaHash.toLowerCase()
  ) {
    throw new ApiError(
      400,
      'Credential payload hashes do not match commitment',
      'COMMITMENT_MISMATCH'
    );
  }

  let signaturePayload = null;
  if (item.issuerSignature) {
    signaturePayload = buildIssuerSignatureMessage({
      commitment: item.commitment,
      subjectHash: item.subjectHash,
      schemaHash: item.schemaHash,
      credentialType: item.credentialType,
    });
    let recovered;
    try {
      recovered = ethers.verifyMessage(signaturePayload, item.issuerSignature);
    } catch {
      throw new ApiError(400, 'Malformed issuer digital signature', 'INVALID_ISSUER_SIGNATURE');
    }
    if (recovered.toLowerCase() !== issuerWallet.toLowerCase()) {
      throw new ApiError(
        403,
        'Issuer digital signature does not match issuer wallet',
        'INVALID_ISSUER_SIGNATURE'
      );
    }
  }

  return { signaturePayload };
}

async function persistCredentialRecord({
  issuerUser,
  subject,
  item,
  txHash,
  txInfo,
  signaturePayload,
  documentRequestId = undefined,
  attachmentMeta = null,
  skipDefaultNotification = false,
}) {
  const subjectId = subject._id.toString();
  const claimPlaintext = Buffer.from(
    JSON.stringify({ attributes: item.attributes, salt: item.salt }),
    'utf8'
  );
  const encrypted = cryptoService.encryptBuffer(claimPlaintext, subjectId);
  const verificationRef = crypto.randomBytes(16).toString('hex');

  const createPayload = {
    issuerId: issuerUser.id,
    subjectId,
    issuerWallet: issuerUser.walletAddress.toLowerCase(),
    issuerName: issuerUser.institutionName || issuerUser.fullName,
    credentialType: item.credentialType,
    title: item.title,
    commitment: item.commitment.toLowerCase(),
    subjectHash: item.subjectHash.toLowerCase(),
    schemaHash: item.schemaHash.toLowerCase(),
    encryptedClaims: {
      ciphertext: encrypted.ciphertext.toString('base64'),
      encryption: encrypted.encryption,
    },
    verificationRef,
    issuerSignature: item.issuerSignature || null,
    signaturePayload,
    issuanceTxHash: txHash.toLowerCase(),
    status: CREDENTIAL_STATUS.ACTIVE,
    issuedAt: new Date(txInfo.issuedAtUnix * 1000),
    expiresAt: txInfo.expiresAtUnix ? new Date(txInfo.expiresAtUnix * 1000) : null,
    linkedDocumentId: item.linkedDocumentId || null,
  };

  if (documentRequestId) {
    createPayload.documentRequestId = documentRequestId;
  }

  if (attachmentMeta) {
    createPayload.attachmentIpfsCid = attachmentMeta.ipfsCid;
    createPayload.attachmentFilename = attachmentMeta.filename;
    createPayload.attachmentMimeType = attachmentMeta.mimeType;
    createPayload.attachmentFileHash = attachmentMeta.fileHash;
    createPayload.attachmentEncryption = attachmentMeta.encryption;
  }

  const credential = await Credential.create(createPayload);

  if (!skipDefaultNotification) {
    await createNotification({
      recipientId: subject._id,
      type: 'CREDENTIAL_ISSUED',
      title: 'New Verifiable Credential Issued',
      message: `${credential.issuerName} issued "${credential.title}" (${credential.credentialType}) to your vault.`,
      resourceType: 'CREDENTIAL',
      resourceId: credential._id.toString(),
    });
  }

  return credential;
}

async function recordIssuedCredential({ issuerUser, payload, req = null }) {
  if (!issuerUser.walletAddress) {
    throw new ApiError(400, 'Issuer Ethereum wallet is not linked', 'WALLET_NOT_LINKED');
  }

  const subject = await User.findOne({ email: payload.subjectEmail, role: ROLES.USER });
  if (!subject) {
    throw new ApiError(404, 'Citizen holder account not found', 'SUBJECT_NOT_FOUND');
  }

  const { signaturePayload } = assertItemHashesAndSignature({
    item: payload,
    subjectId: subject._id.toString(),
    issuerWallet: issuerUser.walletAddress,
  });

  const existing = await Credential.findOne({
    $or: [
      { commitment: payload.commitment.toLowerCase() },
      { issuanceTxHash: payload.txHash.toLowerCase() },
    ],
  });
  if (existing) {
    throw new ApiError(
      409,
      'A credential with this commitment or transaction hash already exists',
      'CREDENTIAL_EXISTS'
    );
  }

  const txInfo = await blockchainService.verifyIssuanceTx({
    txHash: payload.txHash,
    expectedCommitment: payload.commitment,
    expectedIssuerWallet: issuerUser.walletAddress,
  });

  const credential = await persistCredentialRecord({
    issuerUser,
    subject,
    item: payload,
    txHash: payload.txHash,
    txInfo,
    signaturePayload,
  });

  await recordAudit({
    actor: issuerUser,
    action: 'CREDENTIAL_ISSUED',
    resourceType: 'CREDENTIAL',
    resourceId: credential._id.toString(),
    status: 'SUCCESS',
    txHash: credential.issuanceTxHash,
    metadata: {
      credentialType: credential.credentialType,
      commitment: credential.commitment,
      subjectId: subject._id.toString(),
      signedByIssuer: Boolean(credential.issuerSignature),
    },
    req,
  });

  return credential.toJSON();
}

async function recordBulkCredentials({ issuerUser, txHash, items, req = null }) {
  if (!issuerUser.walletAddress) {
    throw new ApiError(400, 'Issuer Ethereum wallet is not linked', 'WALLET_NOT_LINKED');
  }

  const normalizedTxHash = txHash.toLowerCase();
  const existingTx = await Credential.findOne({ issuanceTxHash: normalizedTxHash });
  if (existingTx) {
    throw new ApiError(
      409,
      'Batch transaction hash has already been recorded',
      'CREDENTIAL_EXISTS'
    );
  }

  const resolvedEntries = [];
  for (const item of items) {
    const subject = await User.findOne({ email: item.subjectEmail, role: ROLES.USER });
    if (!subject) {
      throw new ApiError(
        404,
        `Citizen holder account not found for ${item.subjectEmail}`,
        'SUBJECT_NOT_FOUND'
      );
    }
    const { signaturePayload } = assertItemHashesAndSignature({
      item,
      subjectId: subject._id.toString(),
      issuerWallet: issuerUser.walletAddress,
    });
    const dupCommitment = await Credential.findOne({
      commitment: item.commitment.toLowerCase(),
    });
    if (dupCommitment) {
      throw new ApiError(
        409,
        `Credential commitment ${item.commitment} already exists`,
        'CREDENTIAL_EXISTS'
      );
    }
    resolvedEntries.push({ item, subject, signaturePayload });
  }

  const txMap = await blockchainService.verifyBatchIssuanceTx({
    txHash: normalizedTxHash,
    expectedCommitments: items.map((i) => i.commitment),
    expectedIssuerWallet: issuerUser.walletAddress,
  });

  const createdList = [];
  for (let idx = 0; idx < resolvedEntries.length; idx += 1) {
    const { item, subject, signaturePayload } = resolvedEntries[idx];
    const txInfo = txMap.get(item.commitment.toLowerCase());
    // Unique synthetic suffix in issuanceTxHash is avoided ONLY if model has unique index:
    // Wait: Credential.issuanceTxHash has unique: true! Let's handle batch uniqueness safely:
    // Store normalizedTxHash + ':idx' when batch len > 1? No, txHash format matters for Etherscan/display;
    // Wait: let's check index on Credential.js! If unique:true is on issuanceTxHash, saving 2 rows with same txHash would throw E11000!
    // Caught BEFORE testing! Let's drop unique on issuanceTxHash or compound index { issuanceTxHash, commitment }!
    void idx;
    const cred = await persistCredentialRecord({
      issuerUser,
      subject,
      item,
      txHash: normalizedTxHash,
      txInfo,
      signaturePayload,
    });
    createdList.push(cred.toJSON());
  }

  await recordAudit({
    actor: issuerUser,
    action: 'CREDENTIAL_BULK_ISSUED',
    resourceType: 'CREDENTIAL',
    resourceId: normalizedTxHash,
    status: 'SUCCESS',
    txHash: normalizedTxHash,
    metadata: { count: createdList.length },
    req,
  });

  return createdList;
}

async function attachDocumentToCredential({ issuerUser, credentialId, file, req = null }) {
  const credential = await Credential.findById(credentialId);
  if (!credential) {
    throw new ApiError(404, 'Credential not found', 'CREDENTIAL_NOT_FOUND');
  }
  if (credential.issuerId.toString() !== issuerUser.id) {
    throw new ApiError(
      403,
      'Only the issuing institution can attach files to this credential',
      'FORBIDDEN_CREDENTIAL'
    );
  }

  const fileHash = sha256Buffer(file.buffer);
  const { ciphertext, encryption } = cryptoService.encryptBuffer(
    file.buffer,
    credential.subjectId.toString()
  );
  const ipfsResult = await ipfsService.uploadBuffer(ciphertext);

  credential.attachmentIpfsCid = ipfsResult.cid;
  credential.attachmentFilename = file.originalname || 'certificate';
  credential.attachmentMimeType = file.mimetype;
  credential.attachmentFileHash = fileHash;
  credential.attachmentEncryption = encryption;
  await credential.save();

  await recordAudit({
    actor: issuerUser,
    action: 'CREDENTIAL_ATTACHMENT_UPLOADED',
    resourceType: 'CREDENTIAL',
    resourceId: credential._id.toString(),
    status: 'SUCCESS',
    metadata: { ipfsCid: ipfsResult.cid, fileHash },
    req,
  });

  return credential.toJSON();
}

async function downloadCredentialAttachment({ user, credentialId, req = null }) {
  const credential = await Credential.findById(credentialId).select('+attachmentEncryption');
  if (!credential) {
    throw new ApiError(404, 'Credential not found', 'CREDENTIAL_NOT_FOUND');
  }

  const subjectId = credential.subjectId.toString();
  const issuerId = credential.issuerId.toString();
  if (user.id !== subjectId && user.id !== issuerId) {
    throw new ApiError(403, 'You do not have access to this credential attachment', 'FORBIDDEN_CREDENTIAL');
  }
  if (!credential.attachmentIpfsCid || !credential.attachmentEncryption) {
    throw new ApiError(404, 'No IPFS file attached to this credential', 'ATTACHMENT_NOT_FOUND');
  }

  const ciphertext = await ipfsService.downloadBuffer(credential.attachmentIpfsCid);
  const plaintext = cryptoService.decryptBuffer(
    ciphertext,
    credential.attachmentEncryption,
    subjectId
  );

  const actualHash = sha256Buffer(plaintext);
  if (actualHash !== credential.attachmentFileHash) {
    throw new ApiError(500, 'Credential attachment integrity mismatch', 'INTEGRITY_MISMATCH');
  }

  await recordAudit({
    actor: user,
    action: 'CREDENTIAL_ATTACHMENT_DOWNLOADED',
    resourceType: 'CREDENTIAL',
    resourceId: credential._id.toString(),
    status: 'SUCCESS',
    metadata: { ipfsCid: credential.attachmentIpfsCid },
    req,
  });

  return {
    buffer: plaintext,
    mimeType: credential.attachmentMimeType || 'application/octet-stream',
    filename: credential.attachmentFilename || 'certificate',
    fileHash: credential.attachmentFileHash,
    ipfsCid: credential.attachmentIpfsCid,
  };
}

async function listCredentials({ user, page = 1, limit = 20, status, credentialType }) {
  const filter = {};
  if (user.role === ROLES.USER) {
    filter.subjectId = user.id;
  } else if (user.role === ROLES.ISSUER) {
    filter.issuerId = user.id;
  }
  if (status) {
    filter.status = status;
  }
  if (credentialType) {
    filter.credentialType = credentialType;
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

async function syncStatusWithOnChain(credential, onChain) {
  let changed = false;
  if (onChain.revoked && credential.status !== CREDENTIAL_STATUS.REVOKED) {
    credential.status = CREDENTIAL_STATUS.REVOKED;
    changed = true;
  } else if (!onChain.revoked && onChain.expired && credential.status !== CREDENTIAL_STATUS.EXPIRED) {
    credential.status = CREDENTIAL_STATUS.EXPIRED;
    changed = true;
  }
  if (changed) {
    await credential.save();
  }
}

async function getCredentialWithClaims({ user, credentialId }) {
  const credential = await Credential.findById(credentialId)
    .select('+encryptedClaims')
    .populate('subjectId', 'fullName email')
    .populate('issuerId', 'fullName email institutionName');

  if (!credential) {
    throw new ApiError(404, 'Credential not found', 'CREDENTIAL_NOT_FOUND');
  }

  const subjectId = credential.subjectId._id.toString();
  const issuerId = credential.issuerId._id.toString();
  if (user.id !== subjectId && user.id !== issuerId) {
    throw new ApiError(403, 'You do not have access to this credential', 'FORBIDDEN_CREDENTIAL');
  }

  const decryptedBuffer = cryptoService.decryptBuffer(
    Buffer.from(credential.encryptedClaims.ciphertext, 'base64'),
    credential.encryptedClaims.encryption,
    subjectId
  );
  const claims = JSON.parse(decryptedBuffer.toString('utf8'));
  const commitmentData = computeCredentialCommitment({
    credentialType: credential.credentialType,
    attributes: claims.attributes,
    salt: claims.salt,
  });

  const onChain = await blockchainService.verifyCredentialOnChain(credential.commitment);
  await syncStatusWithOnChain(credential, onChain);

  return {
    credential: credential.toJSON(),
    claims: {
      ...claims,
      zkpInputs: formatZkpInputs(commitmentData),
    },
    issuerSignature: verifyIssuerSignatureRecord(credential),
    onChain,
  };
}

async function revokeCredential({ issuerUser, credentialId, txHash, reason, req = null }) {
  if (!issuerUser.walletAddress) {
    throw new ApiError(400, 'Issuer Ethereum wallet is not linked', 'WALLET_NOT_LINKED');
  }

  const credential = await Credential.findById(credentialId);
  if (!credential) {
    throw new ApiError(404, 'Credential not found', 'CREDENTIAL_NOT_FOUND');
  }

  if (credential.issuerId.toString() !== issuerUser.id) {
    throw new ApiError(
      403,
      'Only the issuing institution can revoke this credential',
      'FORBIDDEN_REVOCATION'
    );
  }

  if (credential.status === CREDENTIAL_STATUS.REVOKED) {
    throw new ApiError(409, 'Credential is already revoked', 'ALREADY_REVOKED');
  }

  const txInfo = await blockchainService.verifyRevocationTx({
    txHash,
    expectedCommitment: credential.commitment,
    expectedIssuerWallet: issuerUser.walletAddress,
  });

  credential.status = CREDENTIAL_STATUS.REVOKED;
  credential.revokedAt = new Date(txInfo.revokedAtUnix * 1000);
  credential.revocationTxHash = txHash.toLowerCase();
  credential.revocationReason = reason;
  await credential.save();

  await recordAudit({
    actor: issuerUser,
    action: 'CREDENTIAL_REVOKED',
    resourceType: 'CREDENTIAL',
    resourceId: credential._id.toString(),
    status: 'SUCCESS',
    txHash: credential.revocationTxHash,
    metadata: {
      commitment: credential.commitment,
      reason,
    },
    req,
  });

  await createNotification({
    recipientId: credential.subjectId,
    type: 'CREDENTIAL_REVOKED',
    title: 'Credential Revoked by Issuer',
    message: `"${credential.title}" was revoked by ${credential.issuerName}. Reason: ${reason}`,
    resourceType: 'CREDENTIAL',
    resourceId: credential._id.toString(),
  });

  return credential.toJSON();
}

function pickPublicCredentialSummary(credential) {
  if (!credential) return null;
  return {
    id: credential._id.toString(),
    title: credential.title,
    credentialType: credential.credentialType,
    issuerName: credential.issuerName,
    issuerWallet: credential.issuerWallet,
    commitment: credential.commitment,
    verificationRef: credential.verificationRef || null,
    attachmentIpfsCid: credential.attachmentIpfsCid || null,
    status: credential.status,
    issuedAt: credential.issuedAt,
    expiresAt: credential.expiresAt,
    revokedAt: credential.revokedAt,
    revocationReason: credential.revocationReason,
    issuanceTxHash: credential.issuanceTxHash,
    revocationTxHash: credential.revocationTxHash,
  };
}

async function checkStatusById(credentialId) {
  const credential = await Credential.findById(credentialId);
  if (!credential) {
    throw new ApiError(404, 'Credential not found', 'CREDENTIAL_NOT_FOUND');
  }
  const onChain = await blockchainService.verifyCredentialOnChain(credential.commitment);
  await syncStatusWithOnChain(credential, onChain);

  return {
    credential: pickPublicCredentialSummary(credential),
    issuerSignature: verifyIssuerSignatureRecord(credential),
    onChain,
  };
}

async function checkStatusByCommitment(commitment) {
  const normalized = commitment.toLowerCase();
  const [onChain, credential] = await Promise.all([
    blockchainService.verifyCredentialOnChain(normalized),
    Credential.findOne({ commitment: normalized }),
  ]);

  if (credential) {
    await syncStatusWithOnChain(credential, onChain);
  }

  return {
    commitment: normalized,
    onChain,
    issuerSignature: verifyIssuerSignatureRecord(credential),
    credential: pickPublicCredentialSummary(credential),
  };
}

async function verifyByQrRef({ verifierUser, verificationRef, req = null }) {
  const normalizedRef = verificationRef.toLowerCase();
  const credential = await Credential.findOne({ verificationRef: normalizedRef });
  if (!credential) {
    await recordAudit({
      actor: verifierUser,
      action: 'QR_CREDENTIAL_VERIFIED',
      resourceType: 'CREDENTIAL',
      resourceId: normalizedRef,
      status: 'FAILURE',
      metadata: { reason: 'QR_REF_NOT_FOUND' },
      req,
    });
    throw new ApiError(404, 'No credential matches this QR verification reference', 'QR_REF_NOT_FOUND');
  }

  const onChain = await blockchainService.verifyCredentialOnChain(credential.commitment);
  await syncStatusWithOnChain(credential, onChain);
  const issuerSignature = verifyIssuerSignatureRecord(credential);

  let verdict = 'VALID';
  if (!onChain.exists) {
    verdict = 'NOT_FOUND_ON_CHAIN';
  } else if (onChain.revoked) {
    verdict = 'REVOKED_ON_CHAIN';
  } else if (onChain.expired) {
    verdict = 'EXPIRED_ON_CHAIN';
  } else if (!onChain.active) {
    verdict = 'ISSUER_SUSPENDED';
  } else if (issuerSignature.present && !issuerSignature.valid) {
    verdict = 'INVALID_ISSUER_SIGNATURE';
  }

  const verified = verdict === 'VALID';

  await recordAudit({
    actor: verifierUser,
    action: 'QR_CREDENTIAL_VERIFIED',
    resourceType: 'CREDENTIAL',
    resourceId: credential._id.toString(),
    status: verified ? 'SUCCESS' : 'FAILURE',
    metadata: {
      verificationRef: normalizedRef,
      commitment: credential.commitment,
      verdict,
      issuerSignature,
    },
    req,
  });

  return {
    verified,
    verdict,
    verificationRef: normalizedRef,
    verifiedAt: new Date().toISOString(),
    credential: pickPublicCredentialSummary(credential),
    issuerSignature,
    onChain,
  };
}

module.exports = {
  assertAuthorizedIssuer,
  buildPreparedItem,
  assertItemHashesAndSignature,
  persistCredentialRecord,
  buildIssuerSignatureMessage,
  verifyIssuerSignatureRecord,
  getIssuerStatus,
  searchStudents,
  getIssuerAnalytics,
  prepareIssuance,
  prepareBulkIssuance,
  recordIssuedCredential,
  recordBulkCredentials,
  attachDocumentToCredential,
  downloadCredentialAttachment,
  listCredentials,
  getCredentialWithClaims,
  revokeCredential,
  checkStatusById,
  checkStatusByCommitment,
  verifyByQrRef,
};
