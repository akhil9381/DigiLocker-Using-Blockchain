'use strict';

const crypto = require('crypto');

/**
 * Computes lowercase SHA-256 hex digest of a Buffer or string.
 * @param {Buffer|string} input
 * @returns {string}
 */
function sha256Buffer(input) {
  return crypto.createHash('sha256').update(input).digest('hex');
}

/**
 * Computes SHA-256 hex digest of a deterministic JSON representation of an object.
 * @param {unknown} value
 * @returns {string}
 */
function sha256Json(value) {
  const canonical = canonicalStringify(value);
  return sha256Buffer(canonical);
}

function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalStringify).join(',')}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`).join(',')}}`;
}

module.exports = {
  sha256Buffer,
  sha256Json,
};
