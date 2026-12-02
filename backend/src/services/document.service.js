'use strict';

const crypto = require('crypto');
const { ethers } = require('ethers');
const { Document, DOCUMENT_STATUS, DOCUMENT_SOURCES } = require('../models/Document');
const { Credential } = require('../models/Credential');
const AuditLog = require('../models/AuditLog');
const cryptoService = require('./crypto.service');
const ipfsService = require('./ipfs.service');
const blockchainService = require('./blockchain.service');
const { recordAudit } = require('./audit.service');
const { sha256Buffer } = require('../utils/hash');
const ApiError = require('../utils/ApiError');

const SORT_MAP = Object.freeze({
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  title_asc: { title: 1, createdAt: -1 },
  title_desc: { title: -1, createdAt: -1 },
  size_desc: { fileSize: -1 },
  size_asc: { fileSize: 1 },
});

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function assertOwnership(doc, user) {
  if (!doc) {
    throw new ApiError(404, 'Document not found', 'DOCUMENT_NOT_FOUND');
  }
  if (doc.ownerId.toString() !== user.id) {
    throw new ApiError(403, 'You do not have access to this document', 'FORBIDDEN_DOCUMENT_ACCESS');
  }
}

async function decryptActiveDocument({ user, documentId, auditAction, req = null }) {
  const document = await Document.findById(documentId).select('+encryption');
  assertOwnership(document, user);

  if (document.status !== DOCUMENT_STATUS.ACTIVE) {
    throw new ApiError(
      410,
      'Document has been archived and cannot be accessed',
      'DOCUMENT_ARCHIVED'
    );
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
    await recordAudit({
      actor: user,
      action: 'DOCUMENT_INTEGRITY_FAILED',
      resourceType: 'DOCUMENT',
      resourceId: document._id.toString(),
      status: 'FAILURE',
      metadata: { ipfsCid: document.ipfsCid },
      req,
    });
    throw new ApiError(500, 'Document integrity verification failed', 'INTEGRITY_MISMATCH');
  }

  await recordAudit({
    actor: user,
    action: auditAction,
    resourceType: 'DOCUMENT',
    resourceId: document._id.toString(),
    status: 'SUCCESS',
    metadata: { ipfsCid: document.ipfsCid },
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

async function uploadDocument({ user, file, title, category, description, req = null }) {
  const fileHash = sha256Buffer(file.buffer);
  const { ciphertext, encryption } = cryptoService.encryptBuffer(file.buffer, user.id);

  const ipfsResult = await ipfsService.uploadBuffer(ciphertext);

  let document;
  try {
    document = await Document.create({
      ownerId: user.id,
      title,
      category,
      description: description || '',
      originalFilename: file.originalname || 'document',
      mimeType: file.mimetype,
      fileSize: file.size,
      encryptedSize: ciphertext.length,
      fileHash,
      ipfsCid: ipfsResult.cid,
      encryption,
      status: DOCUMENT_STATUS.ACTIVE,
    });
  } catch (err) {
    await ipfsService.unpinCid(ipfsResult.cid);
    throw err;
  }

  await recordAudit({
    actor: user,
    action: 'DOCUMENT_UPLOADED',
    resourceType: 'DOCUMENT',
    resourceId: document._id.toString(),
    status: 'SUCCESS',
    metadata: {
      category: document.category,
      fileSize: document.fileSize,
      ipfsCid: document.ipfsCid,
      fileHash: document.fileHash,
    },
    req,
  });

  return document.toJSON();
}

async function listDocuments({
  user,
  page = 1,
  limit = 20,
  category,
  source,
  search,
  includeArchived = 'false',
  sortBy = 'newest',
}) {
  const filter = { ownerId: user.id };

  if (includeArchived !== 'true') {
    filter.status = DOCUMENT_STATUS.ACTIVE;
  }
  if (category) {
    filter.category = category;
  }
  if (source) {
    filter.source = source;
  }
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ title: regex }, { originalFilename: regex }];
  }

  const sort = SORT_MAP[sortBy] || SORT_MAP.newest;
  const skip = (page - 1) * limit;
  const [documents, total] = await Promise.all([
    Document.find(filter).sort(sort).skip(skip).limit(limit),
    Document.countDocuments(filter),
  ]);

  return {
    documents,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

async function getDocumentById({ user, documentId }) {
  const document = await Document.findById(documentId);
  assertOwnership(document, user);
  const ownerHash = ethers.keccak256(ethers.toUtf8Bytes(user.id));
  const payload = document.toJSON();
  return {
    ...payload,
    documentHashBytes32: `0x${document.fileHash}`,
    ownerHashBytes32: ownerHash,
  };
}

async function downloadDocument({ user, documentId, req = null }) {
  return decryptActiveDocument({
    user,
    documentId,
    auditAction: 'DOCUMENT_DOWNLOADED',
    req,
  });
}

async function previewDocument({ user, documentId, req = null }) {
  return decryptActiveDocument({
    user,
    documentId,
    auditAction: 'DOCUMENT_PREVIEWED',
    req,
  });
}

async function anchorDocumentOnChain({ user, documentId, txHash, req = null }) {
  const document = await Document.findById(documentId);
  assertOwnership(document, user);

  if (document.status !== DOCUMENT_STATUS.ACTIVE) {
    throw new ApiError(400, 'Only active documents can be anchored on-chain', 'DOCUMENT_ARCHIVED');
  }
  if (document.anchoredOnChain) {
    throw new ApiError(409, 'Document hash is already anchored on-chain', 'ALREADY_ANCHORED');
  }

  const expectedDocumentHash = `0x${document.fileHash}`;
  const expectedOwnerHash = ethers.keccak256(ethers.toUtf8Bytes(user.id));

  const txInfo = await blockchainService.verifyDocumentAnchorTx({
    txHash,
    expectedDocumentHash,
    expectedOwnerHash,
  });

  document.anchoredOnChain = true;
  document.anchorTxHash = txHash.toLowerCase();
  document.anchoredAt = new Date(txInfo.anchoredAtUnix * 1000);
  await document.save();

  await recordAudit({
    actor: user,
    action: 'DOCUMENT_ANCHORED',
    resourceType: 'DOCUMENT',
    resourceId: document._id.toString(),
    status: 'SUCCESS',
    txHash: document.anchorTxHash,
    metadata: {
      documentHash: expectedDocumentHash,
      anchoredBy: txInfo.anchoredBy,
    },
    req,
  });

  return document.toJSON();
}

async function verifyDocumentIntegrity({ user, documentId, req = null }) {
  const document = await Document.findById(documentId).select('+encryption');
  assertOwnership(document, user);

  const documentHashBytes32 = `0x${document.fileHash}`;
  let ipfsAvailable = false;
  let hashMatches = false;

  try {
    const ciphertext = await ipfsService.downloadBuffer(document.ipfsCid);
    ipfsAvailable = true;
    const plaintext = cryptoService.decryptBuffer(
      ciphertext,
      document.encryption,
      document.ownerId.toString()
    );
    const actualHash = sha256Buffer(plaintext);
    const expectedBuf = Buffer.from(document.fileHash, 'hex');
    const actualBuf = Buffer.from(actualHash, 'hex');
    hashMatches =
      expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
  } catch {
    ipfsAvailable = false;
    hashMatches = false;
  }

  let onChain = { exists: false, ownerHash: null, anchoredBy: null, anchoredAt: null };
  try {
    if (document.source === DOCUMENT_SOURCES.ISSUER_ISSUED && document.credentialId) {
      const linkedCred = await Credential.findById(document.credentialId).select('commitment');
      if (linkedCred?.commitment) {
        const credChain = await blockchainService.verifyCredentialOnChain(linkedCred.commitment);
        onChain = {
          exists: Boolean(credChain.exists && credChain.active),
          active: credChain.active,
          revoked: credChain.revoked,
          expired: credChain.expired,
          ownerHash: null,
          anchoredBy: credChain.issuer,
          anchoredAt: credChain.issuedAt,
        };
      }
    } else {
      onChain = await blockchainService.verifyDocumentHashOnChain(documentHashBytes32);
    }
  } catch {
    // Blockchain optional when not anchored or RPC unavailable during IPFS check
  }

  const verified = ipfsAvailable && hashMatches;

  await recordAudit({
    actor: user,
    action: 'DOCUMENT_INTEGRITY_CHECKED',
    resourceType: 'DOCUMENT',
    resourceId: document._id.toString(),
    status: verified ? 'SUCCESS' : 'FAILURE',
    metadata: {
      ipfsAvailable,
      hashMatches,
      onChainAnchored: onChain.exists,
    },
    req,
  });

  return {
    documentId: document._id.toString(),
    verified,
    ipfsAvailable,
    hashMatches,
    onChainAnchored: onChain.exists,
    onChain,
    fileHash: document.fileHash,
    documentHashBytes32,
    ipfsCid: document.ipfsCid,
    anchorTxHash: document.anchorTxHash,
  };
}

async function getDocumentHistory({ user, documentId, limit = 30 }) {
  const document = await Document.findById(documentId);
  assertOwnership(document, user);

  const logs = await AuditLog.find({
    $or: [
      { resourceType: 'DOCUMENT', resourceId: document._id.toString() },
      { resourceType: 'CONSENT', 'metadata.documentId': document._id.toString() },
    ],
  })
    .sort({ createdAt: -1 })
    .limit(limit);

  return { document: document.toJSON(), history: logs };
}

async function archiveDocument({ user, documentId, req = null }) {
  const document = await Document.findById(documentId);
  assertOwnership(document, user);

  if (document.status !== DOCUMENT_STATUS.ARCHIVED) {
    document.status = DOCUMENT_STATUS.ARCHIVED;
    document.archivedAt = new Date();
    await document.save();

    await ipfsService.unpinCid(document.ipfsCid);

    await recordAudit({
      actor: user,
      action: 'DOCUMENT_ARCHIVED',
      resourceType: 'DOCUMENT',
      resourceId: document._id.toString(),
      status: 'SUCCESS',
      metadata: { ipfsCid: document.ipfsCid },
      req,
    });
  }

  return document.toJSON();
}

module.exports = {
  uploadDocument,
  listDocuments,
  getDocumentById,
  downloadDocument,
  previewDocument,
  anchorDocumentOnChain,
  verifyDocumentIntegrity,
  getDocumentHistory,
  archiveDocument,
};
