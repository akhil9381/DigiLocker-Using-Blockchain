'use strict';

const authService = require('../services/auth.service');
const ApiResponse = require('../utils/ApiResponse');

async function register(req, res, next) {
  try {
    const result = await authService.register(req.body, req);
    return ApiResponse.success(res, {
      statusCode: 201,
      message: 'Account registered successfully',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const result = await authService.login(req.body, req);
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Login successful',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function me(req, res, next) {
  try {
    const user = await authService.getProfile(req.user.id);
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Profile retrieved',
      data: { user },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    const user = await authService.updateProfile({
      userId: req.user.id,
      updates: req.body,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Profile updated successfully',
      data: { user },
    });
  } catch (err) {
    return next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    await authService.changePassword({
      userId: req.user.id,
      currentPassword: req.body.currentPassword,
      newPassword: req.body.newPassword,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Password changed successfully',
      data: { updated: true },
    });
  } catch (err) {
    return next(err);
  }
}

async function requestWalletChallenge(req, res, next) {
  try {
    const challenge = await authService.generateWalletChallenge(req.user.id);
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Wallet signing challenge generated',
      data: challenge,
    });
  } catch (err) {
    return next(err);
  }
}

async function linkWallet(req, res, next) {
  try {
    const user = await authService.linkWallet({
      userId: req.user.id,
      walletAddress: req.body.walletAddress,
      signature: req.body.signature,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Wallet linked successfully',
      data: { user },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  register,
  login,
  me,
  updateProfile,
  changePassword,
  requestWalletChallenge,
  linkWallet,
};
