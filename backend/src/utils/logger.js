'use strict';

const pino = require('pino');
const env = require('../config/env');

const level = env.NODE_ENV === 'test' ? 'silent' : env.NODE_ENV === 'production' ? 'info' : 'debug';

const logger = pino({
  level,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      '*.password',
      '*.passwordHash',
      '*.token',
      '*.jwt',
      '*.secret',
      '*.masterKey',
    ],
    censor: '[REDACTED]',
  },
});

module.exports = logger;
