'use strict';

const consentService = require('../services/consent.service');
const ApiResponse = require('../utils/ApiResponse');

function sanitizeDownloadFilename(name) {
  return (
    String(name || 'document')
      .replace(/["\r\n\\/]/g, '_')
      .trim() || 'document'
  );
}

async function create(req, res, next) {
  try {
    const consent = await consentService.createConsent({
      ownerUser: req.user,
      payload: req.body,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 201,
      message: 'Consent share grant created',
      data: { consent },
    });
  } catch (err) {
    return next(err);
  }
}

async function list(req, res, next) {
  try {
    const { consents, pagination } = await consentService.listConsents({
      user: req.user,
      ...req.query,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Consent shares retrieved',
      data: { consents },
      meta: { pagination },
    });
  } catch (err) {
    return next(err);
  }
}

async function revoke(req, res, next) {
  try {
    const consent = await consentService.revokeConsent({
      ownerUser: req.user,
      consentId: req.params.id,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Consent share revoked',
      data: { consent },
    });
  } catch (err) {
    return next(err);
  }
}

async function downloadSharedDocument(req, res, next) {
  try {
    const result = await consentService.accessSharedDocument({
      verifierUser: req.user,
      consentId: req.params.id,
      req,
    });

    const safeFilename = sanitizeDownloadFilename(result.filename);
    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
    res.setHeader('X-Document-SHA256', result.fileHash);
    res.setHeader('X-IPFS-CID', result.ipfsCid);

    return res.status(200).send(result.buffer);
  } catch (err) {
    return next(err);
  }
}

async function getSharedCredential(req, res, next) {
  try {
    const result = await consentService.accessSharedCredential({
      verifierUser: req.user,
      consentId: req.params.id,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Shared credential retrieved with selective disclosure',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  create,
  list,
  revoke,
  downloadSharedDocument,
  getSharedCredential,
};
