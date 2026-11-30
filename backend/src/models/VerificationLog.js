'use strict';

const mongoose = require('mongoose');

const ZKP_CIRCUITS = Object.freeze([
  'ageVerification',
  'graduationYearVerification',
  'cgpaVerification',
  'degreeVerification',
  'credentialValidity',
]);

const ZKP_VERDICTS = Object.freeze([
  'VALID',
  'INVALID_PROOF',
  'NOT_FOUND_ON_CHAIN',
  'REVOKED_ON_CHAIN',
  'EXPIRED_ON_CHAIN',
  'INVALID_PUBLIC_SIGNALS',
]);

const verificationLogSchema = new mongoose.Schema(
  {
    verifierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    circuitName: {
      type: String,
      enum: ZKP_CIRCUITS,
      required: true,
      index: true,
    },
    credentialCommitment: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    credentialId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Credential',
      default: null,
      index: true,
    },
    proofHash: {
      type: String,
      required: true,
    },
    publicSignals: {
      type: [String],
      required: true,
    },
    claimSummary: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    zkpValid: {
      type: Boolean,
      required: true,
    },
    onChainExists: {
      type: Boolean,
      required: true,
    },
    onChainActive: {
      type: Boolean,
      required: true,
    },
    onChainProofVerified: {
      type: Boolean,
      default: null,
    },
    verdict: {
      type: String,
      enum: ZKP_VERDICTS,
      required: true,
      index: true,
    },
    reason: {
      type: String,
      required: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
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

verificationLogSchema.index({ verifierId: 1, createdAt: -1 });
verificationLogSchema.index({ credentialCommitment: 1, createdAt: -1 });

const VerificationLog = mongoose.model('VerificationLog', verificationLogSchema);

module.exports = {
  VerificationLog,
  ZKP_CIRCUITS,
  ZKP_VERDICTS,
};
