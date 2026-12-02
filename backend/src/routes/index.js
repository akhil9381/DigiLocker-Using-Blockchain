'use strict';

const fs = require('fs');
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const authRoutes = require('./auth.routes');
const auditRoutes = require('./audit.routes');
const documentRoutes = require('./document.routes');
const credentialRoutes = require('./credential.routes');
const zkpRoutes = require('./zkp.routes');
const consentRoutes = require('./consent.routes');
const notificationRoutes = require('./notification.routes');
const verificationRequestRoutes = require('./verificationRequest.routes');
const documentRequestRoutes = require('./documentRequest.routes');
const adminRoutes = require('./admin.routes');
const zkpService = require('../services/zkp.service');
const { ARTIFACTS_DIR } = require('../config/blockchain');
const ApiResponse = require('../utils/ApiResponse');

const router = express.Router();

router.get('/health', (_req, res) => {
  const networkName = process.env.BLOCKCHAIN_NETWORK || 'localhost';
  const deploymentExists = fs.existsSync(
    path.join(ARTIFACTS_DIR, `deployment.${networkName}.json`)
  );
  const zkpReady = zkpService.getAvailableCircuits().every((c) => c.verificationKeyReady);

  return ApiResponse.success(res, {
    statusCode: 200,
    message: 'API is healthy',
    data: {
      status: 'ok',
      timestamp: new Date().toISOString(),
      database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      zkpReady,
      blockchainConfigured: deploymentExists,
    },
  });
});

router.use('/auth', authRoutes);
router.use('/audit', auditRoutes);
router.use('/documents', documentRoutes);
router.use('/credentials', credentialRoutes);
router.use('/zkp', zkpRoutes);
router.use('/consents', consentRoutes);
router.use('/notifications', notificationRoutes);
router.use('/verification-requests', verificationRequestRoutes);
router.use('/document-requests', documentRequestRoutes);
router.use('/admin', adminRoutes);

module.exports = router;
