'use strict';

const multer = require('multer');
const ApiError = require('../utils/ApiError');

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_MIME_TYPES = Object.freeze([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'application/json',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      return cb(
        new ApiError(
          400,
          `Unsupported file type: ${file.mimetype}. Allowed types: PDF, PNG, JPEG, WEBP, TXT, JSON.`,
          'UNSUPPORTED_FILE_TYPE'
        ),
        false
      );
    }
    return cb(null, true);
  },
});

function runSingleUpload(req, res, next, { required }) {
  upload.single('file')(req, res, (err) => {
    if (err) {
      if (err instanceof ApiError) {
        return next(err);
      }
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(
            new ApiError(413, 'File exceeds the 10 MB maximum upload size', 'FILE_TOO_LARGE')
          );
        }
        return next(new ApiError(400, err.message, 'UPLOAD_ERROR'));
      }
      return next(err);
    }

    if (!req.file) {
      if (!required) {
        return next();
      }
      return next(new ApiError(400, 'Document file is required', 'FILE_REQUIRED'));
    }

    if (!req.file.size || req.file.buffer.length === 0) {
      return next(new ApiError(400, 'Uploaded file cannot be empty', 'EMPTY_FILE'));
    }

    return next();
  });
}

function uploadSingleDocument(req, res, next) {
  return runSingleUpload(req, res, next, { required: true });
}

function uploadOptionalDocument(req, res, next) {
  return runSingleUpload(req, res, next, { required: false });
}

module.exports = {
  uploadSingleDocument,
  uploadOptionalDocument,
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
};
