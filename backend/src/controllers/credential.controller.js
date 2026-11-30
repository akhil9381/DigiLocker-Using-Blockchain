'use strict';

const blockchainService = require('../services/blockchain.service');
const credentialService = require('../services/credential.service');
const ApiResponse = require('../utils/ApiResponse');

function sanitizeFilename(name) {
  return (
    String(name || 'certificate')
      .replace(/["\r\n\\/]/g, '_')
      .trim() || 'certificate'
  );
}

async function getBlockchainConfig(_req, res, next) {
  try {
    const config = blockchainService.getPublicConfig();
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Blockchain contract configuration retrieved',
      data: config,
    });
  } catch (err) {
    return next(err);
  }
}

async function getIssuerStatus(req, res, next) {
  try {
    const status = await credentialService.getIssuerStatus(req.user);
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Issuer on-chain status retrieved',
      data: status,
    });
  } catch (err) {
    return next(err);
  }
}

async function searchStudents(req, res, next) {
  try {
    const { students, pagination } = await credentialService.searchStudents(req.query);
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Students retrieved',
      data: { students },
      meta: { pagination },
    });
  } catch (err) {
    return next(err);
  }
}

async function getIssuerAnalytics(req, res, next) {
  try {
    const analytics = await credentialService.getIssuerAnalytics(req.user);
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Issuer analytics retrieved',
      data: analytics,
    });
  } catch (err) {
    return next(err);
  }
}

async function prepare(req, res, next) {
  try {
    const prepared = await credentialService.prepareIssuance({
      issuerUser: req.user,
      ...req.body,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Credential issuance payload prepared for on-chain registration',
      data: { prepared },
    });
  } catch (err) {
    return next(err);
  }
}

async function prepareBulk(req, res, next) {
  try {
    const preparedItems = await credentialService.prepareBulkIssuance({
      issuerUser: req.user,
      items: req.body.items,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Bulk credential issuance payloads prepared',
      data: { items: preparedItems },
    });
  } catch (err) {
    return next(err);
  }
}

async function issue(req, res, next) {
  try {
    const credential = await credentialService.recordIssuedCredential({
      issuerUser: req.user,
      payload: req.body,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 201,
      message: 'Credential issued and anchored on-chain',
      data: { credential },
    });
  } catch (err) {
    return next(err);
  }
}

async function issueBulk(req, res, next) {
  try {
    const credentials = await credentialService.recordBulkCredentials({
      issuerUser: req.user,
      txHash: req.body.txHash,
      items: req.body.items,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 201,
      message: `${credentials.length} credentials issued in batch and anchored on-chain`,
      data: { credentials },
    });
  } catch (err) {
    return next(err);
  }
}

async function uploadAttachment(req, res, next) {
  try {
    const credential = await credentialService.attachDocumentToCredential({
      issuerUser: req.user,
      credentialId: req.params.id,
      file: req.file,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Encrypted credential certificate uploaded to IPFS',
      data: { credential },
    });
  } catch (err) {
    return next(err);
  }
}

async function downloadAttachment(req, res, next) {
  try {
    const result = await credentialService.downloadCredentialAttachment({
      user: req.user,
      credentialId: req.params.id,
      req,
    });
    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${sanitizeFilename(result.filename)}"`);
    res.setHeader('X-Document-SHA256', result.fileHash);
    res.setHeader('X-IPFS-CID', result.ipfsCid);
    return res.status(200).send(result.buffer);
  } catch (err) {
    return next(err);
  }
}

async function list(req, res, next) {
  try {
    const { credentials, pagination } = await credentialService.listCredentials({
      user: req.user,
      ...req.query,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Credentials retrieved',
      data: { credentials },
      meta: { pagination },
    });
  } catch (err) {
    return next(err);
  }
}

async function getById(req, res, next) {
  try {
    const result = await credentialService.getCredentialWithClaims({
      user: req.user,
      credentialId: req.params.id,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Credential retrieved',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function revoke(req, res, next) {
  try {
    const credential = await credentialService.revokeCredential({
      issuerUser: req.user,
      credentialId: req.params.id,
      txHash: req.body.txHash,
      reason: req.body.reason,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Credential revoked and synced',
      data: { credential },
    });
  } catch (err) {
    return next(err);
  }
}

async function getStatus(req, res, next) {
  try {
    const result = await credentialService.checkStatusById(req.params.id);
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Credential on-chain status retrieved',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function verifyByCommitment(req, res, next) {
  try {
    const result = await credentialService.checkStatusByCommitment(req.params.commitment);
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Credential commitment status verified on-chain',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function verifyByQrRef(req, res, next) {
  try {
    const result = await credentialService.verifyByQrRef({
      verifierUser: req.user,
      verificationRef: req.params.ref,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: result.verified
        ? 'QR credential authenticity verified on-chain'
        : `QR verification completed with verdict: ${result.verdict}`,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getBlockchainConfig,
  getIssuerStatus,
  searchStudents,
  getIssuerAnalytics,
  prepare,
  prepareBulk,
  issue,
  issueBulk,
  uploadAttachment,
  downloadAttachment,
  list,
  getById,
  revoke,
  getStatus,
  verifyByCommitment,
  verifyByQrRef,
};
