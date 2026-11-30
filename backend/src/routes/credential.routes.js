'use strict';

const express = require('express');
const credentialController = require('../controllers/credential.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { uploadSingleDocument } = require('../middleware/upload.middleware');
const { validate } = require('../middleware/validate.middleware');
const { ROLES } = require('../models/User');
const {
  prepareCredentialSchema,
  prepareBulkCredentialsSchema,
  issueCredentialSchema,
  issueBulkCredentialsSchema,
  revokeCredentialSchema,
  credentialIdParamSchema,
  commitmentParamSchema,
  verificationRefParamSchema,
  listCredentialsSchema,
  searchStudentsSchema,
} = require('../validators/credential.validator');

const router = express.Router();

router.use(authenticate);

router.get('/blockchain-config', credentialController.getBlockchainConfig);
router.get('/issuer-status', authorize(ROLES.ISSUER), credentialController.getIssuerStatus);
router.get(
  '/students',
  authorize(ROLES.ISSUER),
  validate(searchStudentsSchema),
  credentialController.searchStudents
);
router.get('/analytics', authorize(ROLES.ISSUER), credentialController.getIssuerAnalytics);

router.post(
  '/prepare',
  authorize(ROLES.ISSUER),
  validate(prepareCredentialSchema),
  credentialController.prepare
);

router.post(
  '/bulk/prepare',
  authorize(ROLES.ISSUER),
  validate(prepareBulkCredentialsSchema),
  credentialController.prepareBulk
);

router.post(
  '/bulk',
  authorize(ROLES.ISSUER),
  validate(issueBulkCredentialsSchema),
  credentialController.issueBulk
);

router.post(
  '/',
  authorize(ROLES.ISSUER),
  validate(issueCredentialSchema),
  credentialController.issue
);

router.get(
  '/',
  authorize(ROLES.USER, ROLES.ISSUER, ROLES.ADMIN),
  validate(listCredentialsSchema),
  credentialController.list
);

router.get(
  '/verify/:commitment',
  validate(commitmentParamSchema),
  credentialController.verifyByCommitment
);

router.get(
  '/qr/:ref',
  validate(verificationRefParamSchema),
  credentialController.verifyByQrRef
);

router.get(
  '/:id/status',
  validate(credentialIdParamSchema),
  credentialController.getStatus
);

router.post(
  '/:id/attachment',
  authorize(ROLES.ISSUER),
  validate(credentialIdParamSchema),
  uploadSingleDocument,
  credentialController.uploadAttachment
);

router.get(
  '/:id/attachment',
  authorize(ROLES.USER, ROLES.ISSUER),
  validate(credentialIdParamSchema),
  credentialController.downloadAttachment
);

router.get(
  '/:id',
  authorize(ROLES.USER, ROLES.ISSUER),
  validate(credentialIdParamSchema),
  credentialController.getById
);

router.patch(
  '/:id/revoke',
  authorize(ROLES.ISSUER),
  validate(revokeCredentialSchema),
  credentialController.revoke
);

module.exports = router;
