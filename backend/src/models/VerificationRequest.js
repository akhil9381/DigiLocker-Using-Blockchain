'use strict';

const mongoose = require('mongoose');

const REQUEST_TYPES = Object.freeze([
  'DOCUMENT',
  'CREDENTIAL',
  'ZKP_AGE',
  'ZKP_GRADUATION_YEAR',
  'ZKP_CGPA',
  'ZKP_DEGREE',
]);

const REQUEST_STATUS = Object.freeze({
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  EXPIRED: 'EXPIRED',
});

const verificationRequestSchema = new mongoose.Schema(
  {
    verifierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    requestedType: {
      type: String,
      enum: REQUEST_TYPES,
      required: true,
      index: true,
    },
    credentialType: {
      type: String,
      trim: true,
      default: null,
    },
    requestedAttributes: {
      type: [String],
      default: [],
    },
    zkpParameters: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    purpose: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 300,
    },
    verifierNonce: {
      type: String,
      trim: true,
      default: null,
    },
    status: {
      type: String,
      enum: Object.values(REQUEST_STATUS),
      default: REQUEST_STATUS.PENDING,
      index: true,
    },
    responseConsentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ConsentShare',
      default: null,
    },
    responseVerificationLogId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'VerificationLog',
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 300,
      default: null,
    },
    respondedAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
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

verificationRequestSchema.index({ userId: 1, status: 1, createdAt: -1 });
verificationRequestSchema.index({ verifierId: 1, status: 1, createdAt: -1 });

const VerificationRequest = mongoose.model('VerificationRequest', verificationRequestSchema);

module.exports = {
  VerificationRequest,
  REQUEST_TYPES,
  REQUEST_STATUS,
};
