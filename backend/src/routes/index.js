'use strict';

const express = require('express');
const authRoutes = require('./auth.routes');
const auditRoutes = require('./audit.routes');
const documentRoutes = require('./document.routes');
const ApiResponse = require('../utils/ApiResponse');

const router = express.Router();

router.get('/health', (_req, res) => {
  return ApiResponse.success(res, {
    statusCode: 200,
    message: 'API is healthy',
    data: {
      status: 'ok',
      timestamp: new Date().toISOString(),
    },
  });
});

router.use('/auth', authRoutes);
router.use('/audit', auditRoutes);
router.use('/documents', documentRoutes);

module.exports = router;
