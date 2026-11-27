'use strict';

/**
 * Standardized API response helper.
 */
class ApiResponse {
  static success(res, { statusCode = 200, message = 'Success', data = null, meta = null } = {}) {
    const payload = {
      success: true,
      message,
      data,
    };

    if (meta !== null) {
      payload.meta = meta;
    }

    return res.status(statusCode).json(payload);
  }
}

module.exports = ApiResponse;
