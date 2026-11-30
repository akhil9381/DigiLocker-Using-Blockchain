'use strict';

const mongoose = require('mongoose');

const CONSENT_RESOURCE_TYPES = Object.freeze({
  DOCUMENT: 'DOCUMENT',
  CREDENTIAL: 'CREDENTIAL',
});

const CONSENT_STATUS = Object.freeze({
  ACTIVE: 'ACTIVE',
  REVOKED: 'REVOKED',
  EXPIRED: 'EXPIRED',
});

const consentShareSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    verifierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    resourceType: {
      type: String,
      enum: Object.values(CONSENT_RESOURCE_TYPES),
      required: true,
      index: true,
    },
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      default: null,
    },
    credentialId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Credential',
      default: null,
    },
    allowedAttributes: {
      type: [String],
      default: [],
    },
    purpose: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 300,
    },
    shareToken: {
      type: String,
      required: true,
      unique: true,
    },
    status: {
      type: String,
      enum: Object.values(CONSENT_STATUS),
      default: CONSENT_STATUS.ACTIVE,
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    maxAccessCount: {
      type: Number,
      default: null,
      min: 1,
    },
    accessCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastAccessedAt: {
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
        return ret;
      },
    },
  }
);

consentShareSchema.index({ ownerId: 1, status: 1, createdAt: -1 });
consentShareSchema.index({ verifierId: 1, status: 1, createdAt: -1 });

const ConsentShare = mongoose.model('ConsentShare', consentShareSchema);

module.exports = {
  ConsentShare,
  CONSENT_RESOURCE_TYPES,
  CONSENT_STATUS,
};
