'use strict';

const express = require('express');
const zkpController = require('../controllers/zkp.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { validate } = require('../middleware/validate.middleware');
const { zkpRateLimiter } = require('../middleware/rateLimit.middleware');
const { ROLES } = require('../models/User');
const {
  verifyProofSchema,
  listVerificationsSchema,
  verificationIdParamSchema,
} = require('../validators/zkp.validator');

const router = express.Router();

router.use(authenticate);

router.get('/circuits', zkpController.getCircuits);
router.post('/challenge', authorize(ROLES.VERIFIER, ROLES.ADMIN), zkpController.createChallenge);
router.post(
  '/verify',
  zkpRateLimiter,
  authorize(ROLES.VERIFIER, ROLES.USER, ROLES.ADMIN),
  validate(verifyProofSchema),
  zkpController.verify
);
router.get('/history', validate(listVerificationsSchema), zkpController.getHistory);
router.get('/reports/:id', validate(verificationIdParamSchema), zkpController.getReport);

module.exports = router;
