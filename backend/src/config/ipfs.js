'use strict';

const env = require('./env');

module.exports = Object.freeze({
  apiUrl: env.IPFS_API_URL.replace(/\/+$/, ''),
  timeoutMs: 15000,
});
