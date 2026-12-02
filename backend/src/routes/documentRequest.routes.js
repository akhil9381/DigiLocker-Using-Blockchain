'use strict';

const express = require('express');
const documentRequestController = require('../controllers/documentRequest.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { uploadOptionalDocument } = require('../middleware/upload.middleware');
const { validate } = require('../middleware/validate.middleware');
const { ROLES } = require('../models/User');
const {
  listIssuersSchema,
  createDocumentRequestSchema,
  listDocumentRequestsSchema,
  requestIdParamSchema,
  cancelDocumentRequestSchema,
  respondDocumentRequestSchema,
  assignDocumentRequestSchema,
  reviewDocumentRequestSchema,
  prepareRequestIssuanceSchema,
  finalizeRequestIssuanceSchema,
} = require('../validators/documentRequest.validator');

const router = express.Router();

router.use(authenticate);

router.get(
  '/issuers',
  authorize(ROLES.USER, ROLES.ADMIN),
  validate(listIssuersSchema),
  documentRequestController.listAuthorizedIssuers
);

router.get(
  '/stats',
  authorize(ROLES.USER, ROLES.ISSUER),
  documentRequestController.getStats
);

router.post(
  '/',
  authorize(ROLES.USER),
  validate(createDocumentRequestSchema),
  documentRequestController.create
);

router.get(
  '/',
  authorize(ROLES.USER, ROLES.ISSUER),
  validate(listDocumentRequestsSchema),
  documentRequestController.list
);

router.get(
  '/:id',
  authorize(ROLES.USER, ROLES.ISSUER),
  validate(requestIdParamSchema),
  documentRequestController.getById
);

router.patch(
  '/:id/cancel',
  authorize(ROLES.USER),
  validate(cancelDocumentRequestSchema),
  documentRequestController.cancel
);

router.patch(
  '/:id/respond',
  authorize(ROLES.USER),
  validate(respondDocumentRequestSchema),
  documentRequestController.respond
);

router.patch(
  '/:id/assign',
  authorize(ROLES.ISSUER),
  validate(assignDocumentRequestSchema),
  documentRequestController.assign
);

router.patch(
  '/:id/review',
  authorize(ROLES.ISSUER),
  validate(reviewDocumentRequestSchema),
  documentRequestController.review
);

router.post(
  '/:id/prepare-issuance',
  authorize(ROLES.ISSUER),
  validate(prepareRequestIssuanceSchema),
  documentRequestController.prepareIssuance
);

router.post(
  '/:id/finalize-issuance',
  authorize(ROLES.ISSUER),
  uploadOptionalDocument,
  validate(finalizeRequestIssuanceSchema),
  documentRequestController.finalizeIssuance
);

module.exports = router;
