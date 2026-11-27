'use strict';

const mongoose = require('mongoose');

const ROLES = Object.freeze({
  USER: 'USER',
  ISSUER: 'ISSUER',
  VERIFIER: 'VERIFIER',
  ADMIN: 'ADMIN',
});

const SELF_REGISTER_ROLES = Object.freeze([ROLES.USER, ROLES.ISSUER, ROLES.VERIFIER]);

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
};
