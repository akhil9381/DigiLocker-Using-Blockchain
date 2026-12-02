'use strict';

const mongoose = require('mongoose');

const DOCUMENT_CATEGORIES = Object.freeze([
  'IDENTITY',
  'EDUCATION',
  'EMPLOYMENT',
  'FINANCIAL',
  'MEDICAL',
  'LEGAL',
  'OTHER',
]);

const DOCUMENT_STATUS = Object.freeze({
  ACTIVE: 'ACTIVE',
  ARCHIVED: 'ARCHIVED',
});

const DOCUMENT_SOURCES = Object.freeze({
  HOLDER_UPLOADED: 'HOLDER_UPLOADED',
  ISSUER_ISSUED: 'ISSUER_ISSUED',
});

const encryptionMetadataSchema = new mongoose.Schema(
  {
    algorithm: { type: String, required: true, default: 'aes-256-gcm' },
    iv: { type: String, required: true },
    authTag: { type: String, required: true },
    wrappedDek: { type: String, required: true },
    keyIv: { type: String, required: true },
    keyAuthTag: { type: String, required: true },
  },
  { _id: false }
);

const documentSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 150,
    },
    category: {
      type: String,
      enum: DOCUMENT_CATEGORIES,
      default: 'OTHER',
      index: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    originalFilename: {
      type: String,
      required: true,
      trim: true,
    },
    mimeType: {
      type: String,
      required: true,
      trim: true,
    },
    fileSize: {
      type: Number,
      required: true,
      min: 1,
    },
    encryptedSize: {
      type: Number,
      required: true,
      min: 1,
    },
    fileHash: {
      type: String,
      required: true,
      index: true,
    },
    ipfsCid: {
      type: String,
      required: true,
      index: true,
    },
    encryption: {
      type: encryptionMetadataSchema,
      required: true,
      select: false,
    },
    anchoredOnChain: {
      type: Boolean,
      default: false,
      index: true,
    },
    anchorTxHash: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
    },
    anchoredAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: Object.values(DOCUMENT_STATUS),
      default: DOCUMENT_STATUS.ACTIVE,
      index: true,
    },
    source: {
      type: String,
      enum: Object.values(DOCUMENT_SOURCES),
      default: DOCUMENT_SOURCES.HOLDER_UPLOADED,
      index: true,
    },
    issuerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    issuerName: {
      type: String,
      trim: true,
      default: null,
    },
    credentialId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Credential',
      default: null,
    },
    documentRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DocumentRequest',
      default: null,
    },
    archivedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        delete ret.encryption;
        return ret;
      },
    },
  }
);

documentSchema.index({ ownerId: 1, status: 1, createdAt: -1 });
documentSchema.index({ ownerId: 1, source: 1, status: 1, createdAt: -1 });

const Document = mongoose.model('Document', documentSchema);

module.exports = {
  Document,
  DOCUMENT_CATEGORIES,
  DOCUMENT_STATUS,
  DOCUMENT_SOURCES,
};
