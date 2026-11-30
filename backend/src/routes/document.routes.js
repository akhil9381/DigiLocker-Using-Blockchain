'use strict';

const express = require('express');
const documentController = require('../controllers/document.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { uploadSingleDocument } = require('../middleware/upload.middleware');
const { validate } = require('../middleware/validate.middleware');
const { ROLES } = require('../models/User');
const {
  uploadDocumentSchema,
  listDocumentsSchema,
  documentIdParamSchema,
  anchorDocumentSchema,
} = require('../validators/document.validator');

const router = express.Router();

router.use(authenticate, authorize(ROLES.USER));

router.post(
  '/',
  uploadSingleDocument,
  validate(uploadDocumentSchema),
  documentController.upload
);
router.get('/', validate(listDocumentsSchema), documentController.list);
router.get('/:id', validate(documentIdParamSchema), documentController.getById);
router.get('/:id/preview', validate(documentIdParamSchema), documentController.preview);
router.get('/:id/download', validate(documentIdParamSchema), documentController.download);
router.post('/:id/anchor', validate(anchorDocumentSchema), documentController.anchor);
router.get(
  '/:id/verify-integrity',
  validate(documentIdParamSchema),
  documentController.verifyIntegrity
);
router.get('/:id/history', validate(documentIdParamSchema), documentController.getHistory);
router.delete('/:id', validate(documentIdParamSchema), documentController.archive);

module.exports = router;
