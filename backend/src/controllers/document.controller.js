'use strict';

const documentService = require('../services/document.service');
const ApiResponse = require('../utils/ApiResponse');

function sanitizeDownloadFilename(name) {
  return (
    String(name || 'document')
      .replace(/["\r\n\\/]/g, '_')
      .trim() || 'document'
  );
}

function sendDecryptedDocument(res, result, disposition) {
  const safeFilename = sanitizeDownloadFilename(result.filename);
  res.setHeader('Content-Type', result.mimeType);
  res.setHeader('Content-Disposition', `${disposition}; filename="${safeFilename}"`);
  res.setHeader('X-Document-SHA256', result.fileHash);
  res.setHeader('X-IPFS-CID', result.ipfsCid);
  return res.status(200).send(result.buffer);
}

async function upload(req, res, next) {
  try {
    const document = await documentService.uploadDocument({
      user: req.user,
      file: req.file,
      title: req.body.title,
      category: req.body.category,
      description: req.body.description,
      req,
    });

    return ApiResponse.success(res, {
      statusCode: 201,
      message: 'Document encrypted and stored on IPFS',
      data: { document },
    });
  } catch (err) {
    return next(err);
  }
}

async function list(req, res, next) {
  try {
    const { documents, pagination } = await documentService.listDocuments({
      user: req.user,
      ...req.query,
    });

    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Documents retrieved',
      data: { documents },
      meta: { pagination },
    });
  } catch (err) {
    return next(err);
  }
}

async function getById(req, res, next) {
  try {
    const document = await documentService.getDocumentById({
      user: req.user,
      documentId: req.params.id,
    });

    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Document metadata retrieved',
      data: { document },
    });
  } catch (err) {
    return next(err);
  }
}

async function download(req, res, next) {
  try {
    const result = await documentService.downloadDocument({
      user: req.user,
      documentId: req.params.id,
      req,
    });
    return sendDecryptedDocument(res, result, 'attachment');
  } catch (err) {
    return next(err);
  }
}

async function preview(req, res, next) {
  try {
    const result = await documentService.previewDocument({
      user: req.user,
      documentId: req.params.id,
      req,
    });
    return sendDecryptedDocument(res, result, 'inline');
  } catch (err) {
    return next(err);
  }
}

async function anchor(req, res, next) {
  try {
    const document = await documentService.anchorDocumentOnChain({
      user: req.user,
      documentId: req.params.id,
      txHash: req.body.txHash,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Document integrity hash anchored on blockchain',
      data: { document },
    });
  } catch (err) {
    return next(err);
  }
}

async function verifyIntegrity(req, res, next) {
  try {
    const verification = await documentService.verifyDocumentIntegrity({
      user: req.user,
      documentId: req.params.id,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Document integrity verification completed',
      data: verification,
    });
  } catch (err) {
    return next(err);
  }
}

async function getHistory(req, res, next) {
  try {
    const result = await documentService.getDocumentHistory({
      user: req.user,
      documentId: req.params.id,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Document access history retrieved',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function archive(req, res, next) {
  try {
    const document = await documentService.archiveDocument({
      user: req.user,
      documentId: req.params.id,
      req,
    });

    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Document archived',
      data: { document },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  upload,
  list,
  getById,
  download,
  preview,
  anchor,
  verifyIntegrity,
  getHistory,
  archive,
};
