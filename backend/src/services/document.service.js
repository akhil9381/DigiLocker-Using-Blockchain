'use strict';

const crypto = require('crypto');
const { Document, DOCUMENT_STATUS } = require('../models/Document');
const cryptoService = require('./crypto.service');
const ipfsService = require('./ipfs.service');
const { recordAudit } = require('./audit.service');
const { sha256Buffer } = require('../utils/hash');
const ApiError = require('../utils/ApiError');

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
  search,
  includeArchived = 'false',
}) {
  const filter = { ownerId: user.id };

  if (includeArchived !== 'true') {
    filter.status = DOCUMENT_STATUS.ACTIVE;
  }
  if (category) {
    filter.category = category;
  }
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ title: regex }, { originalFilename: regex }];
  }

  const skip = (page - 1) * limit;
  const [documents, total] = await Promise.all([
    Document.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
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
  return document.toJSON();
}

async function downloadDocument({ user, documentId, req = null }) {
  const document = await Document.findById(documentId).select('+encryption');
  assertOwnership(document, user);

  if (document.status !== DOCUMENT_STATUS.ACTIVE) {
    throw new ApiError(
      410,
      'Document has been archived and cannot be downloaded',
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
    action: 'DOCUMENT_DOWNLOADED',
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
  archiveDocument,
};
