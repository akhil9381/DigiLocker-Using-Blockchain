'use strict';

const express = require('express');
const adminController = require('../controllers/admin.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { validate } = require('../middleware/validate.middleware');
const { ROLES } = require('../models/User');
const {
  listAdminUsersSchema,
  updateUserStatusSchema,
  updateIssuerApprovalSchema,
  listAdminCredentialsSchema,
  listAdminLogsSchema,
} = require('../validators/admin.validator');

const router = express.Router();

router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/analytics', adminController.getAnalytics);
router.get('/users', validate(listAdminUsersSchema), adminController.listUsers);
router.patch('/users/:id/status', validate(updateUserStatusSchema), adminController.updateUserStatus);
router.get('/issuers', validate(listAdminUsersSchema), adminController.listIssuers);
router.patch(
  '/issuers/:id/approval',
  validate(updateIssuerApprovalSchema),
  adminController.updateIssuerApproval
);
router.get(
  '/credentials',
  validate(listAdminCredentialsSchema),
  adminController.listCredentials
);
router.get('/transactions', validate(listAdminLogsSchema), adminController.listTransactions);
router.get(
  '/suspicious-activity',
  validate(listAdminLogsSchema),
  adminController.listSuspiciousActivity
);
router.get('/system-config', adminController.getSystemConfig);

module.exports = router;
