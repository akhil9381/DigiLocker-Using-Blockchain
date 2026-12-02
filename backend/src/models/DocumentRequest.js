'use strict';

const mongoose = require('mongoose');
const { DOCUMENT_CATEGORIES } = require('./Document');
const { CREDENTIAL_TYPES } = require('./Credential');

const DOCUMENT_REQUEST_STATUS = Object.freeze({
  PENDING: 'PENDING',
  UNDER_REVIEW: 'UNDER_REVIEW',
  ADDITIONAL_INFO_REQUIRED: 'ADDITIONAL_INFO_REQUIRED',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  ISSUED: 'ISSUED',
  CANCELLED: 'CANCELLED',
});

const encryptedPayloadSchema = new mongoose.Schema(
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

const assignedPersonnelSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, trim: true, lowercase: true },
    roleTitle: { type: String, trim: true, maxlength: 100, default: 'Verification Officer' },
    assignedAt: { type: Date, required: true },
  },
  { _id: false }
);

const verificationChecklistSchema = new mongoose.Schema(
  {
    recordsChecked: { type: Boolean, default: false },
    identityConfirmed: { type: Boolean, default: false },
    verifiedBy: { type: String, trim: true, maxlength: 150, default: '' },
    verifiedAt: { type: Date, default: null },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { _id: false }
);

const statusHistoryEntrySchema = new mongoose.Schema(
  {
    status: { type: String, enum: Object.values(DOCUMENT_REQUEST_STATUS), required: true },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    changedByRole: { type: String, trim: true, default: 'SYSTEM' },
    remark: { type: String, trim: true, maxlength: 1000, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const documentRequestSchema = new mongoose.Schema(
  {
    requestId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    holderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    issuerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    documentCategory: {
      type: String,
      enum: DOCUMENT_CATEGORIES,
      required: true,
      index: true,
    },
    documentType: {
      type: String,
      enum: CREDENTIAL_TYPES,
      required: true,
      index: true,
    },
    encryptedDetails: {
      type: encryptedPayloadSchema,
      required: true,
      select: false,
    },
    primaryIdentifierMasked: {
      type: String,
      trim: true,
      default: '',
    },
    lookupHashes: {
      type: [String],
      default: [],
      select: false,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    status: {
      type: String,
      enum: Object.values(DOCUMENT_REQUEST_STATUS),
      default: DOCUMENT_REQUEST_STATUS.PENDING,
      index: true,
    },
    issuerRemarks: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    additionalInfoRequested: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    holderResponseNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    assignedPersonnel: {
      type: assignedPersonnelSchema,
      default: null,
    },
    verificationChecklist: {
      type: verificationChecklistSchema,
      default: null,
    },
    statusHistory: {
      type: [statusHistoryEntrySchema],
      default: [],
    },
    issuedCredentialId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Credential',
      default: null,
    },
    issuedDocumentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    issuedAt: {
      type: Date,
      default: null,
    },
    cancelledAt: {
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
        delete ret.encryptedDetails;
        delete ret.lookupHashes;
        return ret;
      },
    },
  }
);

documentRequestSchema.index({ holderId: 1, status: 1, createdAt: -1 });
documentRequestSchema.index({ issuerId: 1, status: 1, createdAt: -1 });
documentRequestSchema.index({ issuerId: 1, documentType: 1, status: 1 });
documentRequestSchema.index({ lookupHashes: 1 });

const DocumentRequest = mongoose.model('DocumentRequest', documentRequestSchema);

module.exports = {
  DocumentRequest,
  DOCUMENT_REQUEST_STATUS,
};
