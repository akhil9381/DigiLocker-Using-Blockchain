'use strict';

const mongoose = require('mongoose');

const CREDENTIAL_TYPES = Object.freeze([
  'AGE_VERIFICATION',
  'DEGREE_CERTIFICATE',
  'MARKSHEET',
  'ENROLLMENT_CERTIFICATE',
  'IDENTITY_CARD',
  'EMPLOYMENT_PROOF',
  'RESIDENCY_PROOF',
]);

const CREDENTIAL_STATUS = Object.freeze({
  ACTIVE: 'ACTIVE',
  REVOKED: 'REVOKED',
  EXPIRED: 'EXPIRED',
});

const encryptedClaimsSchema = new mongoose.Schema(
  {
    ciphertext: { type: String, required: true },
    encryption: {
      algorithm: { type: String, required: true, default: 'aes-256-gcm' },
      iv: { type: String, required: true },
      authTag: { type: String, required: true },
      wrappedDek: { type: String, required: true },
      keyIv: { type: String, required: true },
      keyAuthTag: { type: String, required: true },
    },
  },
  { _id: false }
);

const attachmentEncryptionSchema = new mongoose.Schema(
  {
    algorithm: { type: String, default: 'aes-256-gcm' },
    iv: { type: String },
    authTag: { type: String },
    wrappedDek: { type: String },
    keyIv: { type: String },
    keyAuthTag: { type: String },
  },
  { _id: false }
);

const credentialSchema = new mongoose.Schema(
  {
    issuerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    issuerWallet: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    issuerName: {
      type: String,
      required: true,
      trim: true,
    },
    credentialType: {
      type: String,
      enum: CREDENTIAL_TYPES,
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
    commitment: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    subjectHash: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    schemaHash: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    encryptedClaims: {
      type: encryptedClaimsSchema,
      required: true,
      select: false,
    },
    verificationRef: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
    },
    issuerSignature: {
      type: String,
      trim: true,
      default: null,
    },
    signaturePayload: {
      type: String,
      default: null,
    },
    attachmentIpfsCid: {
      type: String,
      trim: true,
      default: null,
    },
    attachmentFilename: {
      type: String,
      trim: true,
      default: null,
    },
    attachmentMimeType: {
      type: String,
      trim: true,
      default: null,
    },
    attachmentFileHash: {
      type: String,
      trim: true,
      default: null,
    },
    attachmentEncryption: {
      type: attachmentEncryptionSchema,
      default: undefined,
      select: false,
    },
    issuanceTxHash: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    revocationTxHash: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
    },
    revocationReason: {
      type: String,
      trim: true,
      default: null,
    },
    status: {
      type: String,
      enum: Object.values(CREDENTIAL_STATUS),
      default: CREDENTIAL_STATUS.ACTIVE,
      index: true,
    },
    issuedAt: {
      type: Date,
      required: true,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    linkedDocumentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      default: null,
    },
    documentRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DocumentRequest',
      default: undefined,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        delete ret.encryptedClaims;
        delete ret.attachmentEncryption;
        return ret;
      },
    },
  }
);

credentialSchema.index({ subjectId: 1, status: 1, createdAt: -1 });
credentialSchema.index({ issuerId: 1, status: 1, createdAt: -1 });
credentialSchema.index(
  { documentRequestId: 1 },
  { unique: true, partialFilterExpression: { documentRequestId: { $type: 'objectId' } } }
);

const Credential = mongoose.model('Credential', credentialSchema);

module.exports = {
  Credential,
  CREDENTIAL_TYPES,
  CREDENTIAL_STATUS,
};
