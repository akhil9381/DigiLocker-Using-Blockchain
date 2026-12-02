'use strict';

const mongoose = require('mongoose');

const NOTIFICATION_TYPES = Object.freeze([
  'VERIFICATION_REQUEST',
  'REQUEST_APPROVED',
  'REQUEST_REJECTED',
  'DOC_REQUEST_SUBMITTED',
  'DOC_REQUEST_RECEIVED',
  'DOC_REQUEST_UNDER_REVIEW',
  'DOC_REQUEST_INFO_REQUIRED',
  'DOC_REQUEST_INFO_SUBMITTED',
  'DOC_REQUEST_APPROVED',
  'DOC_REQUEST_REJECTED',
  'DOC_REQUEST_ISSUED',
  'DOC_REQUEST_CANCELLED',
  'CONSENT_GRANTED',
  'CONSENT_REVOKED',
  'CREDENTIAL_ISSUED',
  'CREDENTIAL_REVOKED',
  'ISSUER_APPROVED',
  'ISSUER_REJECTED',
  'SYSTEM',
]);

const notificationSchema = new mongoose.Schema(
  {
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    resourceType: {
      type: String,
      trim: true,
      default: null,
    },
    resourceId: {
      type: String,
      trim: true,
      default: null,
    },
    read: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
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

notificationSchema.index({ recipientId: 1, read: 1, createdAt: -1 });

const Notification = mongoose.model('Notification', notificationSchema);

module.exports = {
  Notification,
  NOTIFICATION_TYPES,
};
