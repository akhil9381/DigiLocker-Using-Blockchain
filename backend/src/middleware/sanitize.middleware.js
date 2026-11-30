'use strict';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeValue(value) {
  if (!value || typeof value !== 'object') {
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      sanitizeValue(item);
    }
    return;
  }

  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.has(key) || key.startsWith('$') || key.includes('.')) {
      delete value[key];
      continue;
    }
    sanitizeValue(value[key]);
  }
}

/**
 * Strips MongoDB query operators ($-prefixed keys, dotted keys) and prototype pollution keys
 * recursively from request body, query, and params.
 */
function sanitizeRequest(req, _res, next) {
  sanitizeValue(req.body);
  sanitizeValue(req.query);
  sanitizeValue(req.params);
  next();
}

module.exports = {
  sanitizeRequest,
};
