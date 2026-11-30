'use strict';

const express = require('express');
const auditController = require('../controllers/audit.controller');
const zkpController = require('../controllers/zkp.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { validate } = require('../middleware/validate.middleware');
const { ROLES } = require('../models/User');
const { listAuditLogsSchema } = require('../validators/audit.validator');
const { listVerificationsSchema } = require('../validators/zkp.validator');

const router = express.Router();

router.get('/logs', authenticate, validate(listAuditLogsSchema), auditController.getAuditLogs);
router.get(
  '/verifications',
  authenticate,
  validate(listVerificationsSchema),
  zkpController.getHistory
);
router.get(
  '/platform',
  authenticate,
  authorize(ROLES.ADMIN),
  validate(listAuditLogsSchema),
  auditController.getPlatformAuditLogs
);

module.exports = router;
