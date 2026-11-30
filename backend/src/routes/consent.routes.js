'use strict';

const express = require('express');
const consentController = require('../controllers/consent.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { validate } = require('../middleware/validate.middleware');
const { ROLES } = require('../models/User');
const {
  createConsentSchema,
  listConsentsSchema,
  consentIdParamSchema,
} = require('../validators/consent.validator');

const router = express.Router();

router.use(authenticate);

router.post('/', authorize(ROLES.USER), validate(createConsentSchema), consentController.create);
router.get(
  '/',
  authorize(ROLES.USER, ROLES.VERIFIER, ROLES.ADMIN),
  validate(listConsentsSchema),
  consentController.list
);
router.delete(
  '/:id',
  authorize(ROLES.USER),
  validate(consentIdParamSchema),
  consentController.revoke
);
router.get(
  '/:id/document',
  authorize(ROLES.VERIFIER),
  validate(consentIdParamSchema),
  consentController.downloadSharedDocument
);
router.get(
  '/:id/credential',
  authorize(ROLES.VERIFIER),
  validate(consentIdParamSchema),
  consentController.getSharedCredential
);

module.exports = router;
