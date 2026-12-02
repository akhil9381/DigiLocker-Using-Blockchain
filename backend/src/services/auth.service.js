'use strict';

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { ethers } = require('ethers');
const env = require('../config/env');
const { User, ROLES, ISSUER_APPROVAL_STATUS } = require('../models/User');
const ApiError = require('../utils/ApiError');
const { recordAudit } = require('./audit.service');

const BCRYPT_ROUNDS = 12;

function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      email: user.email,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

function buildWalletChallengeMessage(nonce) {
  return `Sign this message to link your Ethereum wallet to DigiLocker ZKP.\nNonce: ${nonce}`;
}

async function register(payload, req = null) {
  const existing = await User.findOne({ email: payload.email });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists', 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(payload.password, BCRYPT_ROUNDS);

  const userData = {
    fullName: payload.fullName,
    email: payload.email,
    passwordHash,
    role: payload.role,
    issuerApprovalStatus:
      payload.role === ROLES.ISSUER
        ? ISSUER_APPROVAL_STATUS.PENDING
        : ISSUER_APPROVAL_STATUS.NOT_APPLICABLE,
  };

  if (payload.role === ROLES.ISSUER) {
    userData.institutionName = payload.institutionName;
    if (payload.institutionRegistrationId) {
      userData.institutionRegistrationId = payload.institutionRegistrationId;
    }
    if (payload.institutionType) {
      userData.institutionType = payload.institutionType;
    }
    if (Array.isArray(payload.authorizedDocumentTypes) && payload.authorizedDocumentTypes.length) {
      userData.authorizedDocumentTypes = payload.authorizedDocumentTypes;
    }
  }

  if (payload.organizationName) {
    userData.organizationName = payload.organizationName;
  }

  const user = await User.create(userData);
  const token = signAuthToken(user);

  await recordAudit({
    actor: user,
    action: 'AUTH_REGISTER',
    resourceType: 'USER',
    resourceId: user._id.toString(),
    status: 'SUCCESS',
    metadata: { role: user.role },
    req,
  });

  return {
    user: user.toJSON(),
    token,
  };
}

async function login({ email, password }, req = null) {
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    await recordAudit({
      actor: null,
      action: 'AUTH_LOGIN_FAILED',
      resourceType: 'USER',
      status: 'FAILURE',
      metadata: { email, reason: 'USER_NOT_FOUND' },
      req,
    });
    throw new ApiError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const isValid = await bcrypt.compare(password, user.passwordHash);
  if (!isValid) {
    await recordAudit({
      actor: user,
      action: 'AUTH_LOGIN_FAILED',
      resourceType: 'USER',
      resourceId: user._id.toString(),
      status: 'FAILURE',
      metadata: { reason: 'INVALID_PASSWORD' },
      req,
    });
    throw new ApiError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    await recordAudit({
      actor: user,
      action: 'AUTH_LOGIN_FAILED',
      resourceType: 'USER',
      resourceId: user._id.toString(),
      status: 'FAILURE',
      metadata: { reason: 'ACCOUNT_INACTIVE' },
      req,
    });
    throw new ApiError(403, 'Account is deactivated', 'ACCOUNT_INACTIVE');
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = signAuthToken(user);

  await recordAudit({
    actor: user,
    action: 'AUTH_LOGIN',
    resourceType: 'USER',
    resourceId: user._id.toString(),
    status: 'SUCCESS',
    req,
  });

  return {
    user: user.toJSON(),
    token,
  };
}

async function getProfile(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
  }
  return user.toJSON();
}

async function updateProfile({ userId, updates, req = null }) {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
  }

  const allowedKeys = ['fullName', 'phone', 'bio', 'organizationName'];
  if (user.role === ROLES.ISSUER) {
    allowedKeys.push(
      'institutionName',
      'institutionRegistrationId',
      'institutionType',
      'authorizedDocumentTypes',
      'authorizedPersonnel'
    );
  }

  const updatedFields = [];
  for (const key of allowedKeys) {
    if (updates[key] !== undefined) {
      user[key] = updates[key];
      updatedFields.push(key);
    }
  }

  await user.save();

  await recordAudit({
    actor: user,
    action: 'PROFILE_UPDATED',
    resourceType: 'USER',
    resourceId: user._id.toString(),
    status: 'SUCCESS',
    metadata: { updatedFields },
    req,
  });

  return user.toJSON();
}

async function changePassword({ userId, currentPassword, newPassword, req = null }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
  }

  const matches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!matches) {
    await recordAudit({
      actor: user,
      action: 'AUTH_PASSWORD_CHANGE_FAILED',
      resourceType: 'USER',
      resourceId: user._id.toString(),
      status: 'FAILURE',
      metadata: { reason: 'INVALID_CURRENT_PASSWORD' },
      req,
    });
    throw new ApiError(401, 'Current password is incorrect', 'INVALID_CREDENTIALS');
  }

  if (currentPassword === newPassword) {
    throw new ApiError(
      400,
      'New password must differ from current password',
      'PASSWORD_UNCHANGED'
    );
  }

  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await user.save();

  await recordAudit({
    actor: user,
    action: 'AUTH_PASSWORD_CHANGED',
    resourceType: 'USER',
    resourceId: user._id.toString(),
    status: 'SUCCESS',
    req,
  });

  return { updated: true };
}

async function generateWalletChallenge(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
  }

  const nonce = crypto.randomBytes(16).toString('hex');
  user.walletNonce = nonce;
  await user.save();

  return {
    nonce,
    message: buildWalletChallengeMessage(nonce),
  };
}

async function linkWallet({ userId, walletAddress, signature, req = null }) {
  const user = await User.findById(userId).select('+walletNonce');
  if (!user) {
    throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
  }

  if (!user.walletNonce) {
    throw new ApiError(
      400,
      'Please request a wallet signing challenge first',
      'WALLET_CHALLENGE_MISSING'
    );
  }

  const expectedMessage = buildWalletChallengeMessage(user.walletNonce);
  let recoveredAddress;
  try {
    recoveredAddress = ethers.verifyMessage(expectedMessage, signature);
  } catch {
    await recordAudit({
      actor: user,
      action: 'AUTH_WALLET_LINK_FAILED',
      resourceType: 'USER',
      resourceId: user._id.toString(),
      status: 'FAILURE',
      metadata: { reason: 'MALFORMED_SIGNATURE' },
      req,
    });
    throw new ApiError(401, 'Invalid wallet signature', 'INVALID_WALLET_SIGNATURE');
  }

  const normalizedWallet = walletAddress.toLowerCase();
  if (recoveredAddress.toLowerCase() !== normalizedWallet) {
    await recordAudit({
      actor: user,
      action: 'AUTH_WALLET_LINK_FAILED',
      resourceType: 'USER',
      resourceId: user._id.toString(),
      status: 'FAILURE',
      metadata: { reason: 'SIGNATURE_MISMATCH', walletAddress: normalizedWallet },
      req,
    });
    throw new ApiError(
      401,
      'Wallet signature does not match the provided address',
      'WALLET_SIGNATURE_MISMATCH'
    );
  }

  const existingOwner = await User.findOne({
    walletAddress: normalizedWallet,
    _id: { $ne: user._id },
  });
  if (existingOwner) {
    throw new ApiError(
      409,
      'This Ethereum wallet is already linked to another account',
      'WALLET_ALREADY_LINKED'
    );
  }

  user.walletAddress = normalizedWallet;
  user.walletNonce = undefined;
  await user.save();

  await recordAudit({
    actor: user,
    action: 'AUTH_WALLET_LINKED',
    resourceType: 'USER',
    resourceId: user._id.toString(),
    status: 'SUCCESS',
    metadata: { walletAddress: normalizedWallet },
    req,
  });

  return user.toJSON();
}

module.exports = {
  register,
  login,
  getProfile,
  updateProfile,
  changePassword,
  generateWalletChallenge,
  linkWallet,
};
