'use strict';

const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User } = require('../models/User');
const ApiError = require('../utils/ApiError');

/**
 * Verifies the Bearer JWT and attaches the authenticated active user to req.user.
 */
async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new ApiError(401, 'Authentication token is required', 'AUTH_REQUIRED');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new ApiError(401, 'Authentication token is required', 'AUTH_REQUIRED');
    }

    const decoded = jwt.verify(token, env.JWT_SECRET);
    const user = await User.findById(decoded.sub);

    if (!user) {
      throw new ApiError(401, 'Invalid authentication token', 'INVALID_TOKEN');
    }

    if (!user.isActive) {
      throw new ApiError(403, 'Account is deactivated', 'ACCOUNT_INACTIVE');
    }

    req.user = {
      id: user._id.toString(),
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      walletAddress: user.walletAddress || null,
      institutionName: user.institutionName || null,
    };

    return next();
  } catch (err) {
    if (err instanceof ApiError) {
      return next(err);
    }
    if (err.name === 'TokenExpiredError') {
      return next(new ApiError(401, 'Authentication token has expired', 'TOKEN_EXPIRED'));
    }
    if (err.name === 'JsonWebTokenError') {
      return next(new ApiError(401, 'Invalid authentication token', 'INVALID_TOKEN'));
    }
    return next(err);
  }
}

module.exports = {
  authenticate,
};
