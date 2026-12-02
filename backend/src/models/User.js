'use strict';

const mongoose = require('mongoose');

const ROLES = Object.freeze({
  USER: 'USER',
  ISSUER: 'ISSUER',
  VERIFIER: 'VERIFIER',
  ADMIN: 'ADMIN',
});

const SELF_REGISTER_ROLES = Object.freeze([ROLES.USER, ROLES.ISSUER, ROLES.VERIFIER]);

const ISSUER_APPROVAL_STATUS = Object.freeze({
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  NOT_APPLICABLE: 'NOT_APPLICABLE',
});

const INSTITUTION_TYPES = Object.freeze([
  'UNIVERSITY',
  'COLLEGE',
  'GOVERNMENT',
  'EMPLOYER',
  'ORGANIZATION',
  'OTHER',
]);

const authorizedPersonnelSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: { type: String, required: true, trim: true, lowercase: true },
    roleTitle: { type: String, trim: true, maxlength: 100, default: 'Verification Officer' },
    active: { type: Boolean, default: true },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: Object.values(ROLES),
      default: ROLES.USER,
      index: true,
    },
    walletAddress: {
      type: String,
      trim: true,
      lowercase: true,
      unique: true,
      sparse: true,
      set: (val) => (val && val.trim() ? val.trim().toLowerCase() : undefined),
    },
    walletNonce: {
      type: String,
      select: false,
      default: undefined,
    },
    institutionName: {
      type: String,
      trim: true,
      maxlength: 150,
    },
    institutionRegistrationId: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    institutionType: {
      type: String,
      enum: INSTITUTION_TYPES,
      default: undefined,
    },
    authorizedDocumentTypes: {
      type: [String],
      default: undefined,
    },
    authorizedPersonnel: {
      type: [authorizedPersonnelSchema],
      default: [],
    },
    organizationName: {
      type: String,
      trim: true,
      maxlength: 150,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 30,
    },
    bio: {
      type: String,
      trim: true,
      maxlength: 400,
    },
    issuerApprovalStatus: {
      type: String,
      enum: Object.values(ISSUER_APPROVAL_STATUS),
      default: ISSUER_APPROVAL_STATUS.NOT_APPLICABLE,
      index: true,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    approvalNote: {
      type: String,
      trim: true,
      maxlength: 300,
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastLoginAt: {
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
        delete ret.passwordHash;
        delete ret.walletNonce;
        delete ret.__v;
        return ret;
      },
    },
  }
);

const User = mongoose.model('User', userSchema);

module.exports = {
  User,
  ROLES,
  SELF_REGISTER_ROLES,
  ISSUER_APPROVAL_STATUS,
  INSTITUTION_TYPES,
};
