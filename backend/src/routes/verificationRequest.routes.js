'use strict';

const express = require('express');
const verificationRequestController = require('../controllers/verificationRequest.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { validate } = require('../middleware/validate.middleware');
const { ROLES } = require('../models/User');
const {
  createRequestSchema,
  listRequestsSchema,
  approveRequestSchema,
  rejectRequestSchema,
} = require('../validators/verificationRequest.validator');

const router = express.Router();

router.use(authenticate);

router.post(
  '/',
  authorize(ROLES.VERIFIER),
  validate(createRequestSchema),
  verificationRequestController.create
);

router.get(
  '/',
  authorize(ROLES.USER, ROLES.VERIFIER, ROLES.ADMIN),
  validate(listRequestsSchema),
  verificationRequestController.list
);

router.post(
  '/:id/approve',
  authorize(ROLES.USER),
  validate(approveRequestSchema),
  verificationRequestController.approve
);

router.post(
  '/:id/reject',
  authorize(ROLES.USER),
  validate(rejectRequestSchema),
  verificationRequestController.reject
);

module.exports = router;
