'use strict';

const documentRequestService = require('../services/documentRequest.service');
const ApiResponse = require('../utils/ApiResponse');

async function listAuthorizedIssuers(req, res, next) {
  try {
    const result = await documentRequestService.listAuthorizedIssuers(req.query);
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Authorized issuers retrieved',
      data: { issuers: result.issuers },
      meta: { pagination: result.pagination },
    });
  } catch (err) {
    return next(err);
  }
}

async function getStats(req, res, next) {
  try {
    const stats = await documentRequestService.getRequestStats(req.user);
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Document request statistics retrieved',
      data: { stats },
    });
  } catch (err) {
    return next(err);
  }
}

async function create(req, res, next) {
  try {
    const requestRecord = await documentRequestService.createDocumentRequest({
      holderUser: req.user,
      payload: req.body,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 201,
      message: 'Document request submitted to authorized issuer',
      data: { request: requestRecord },
    });
  } catch (err) {
    return next(err);
  }
}

async function list(req, res, next) {
  try {
    const { requests, pagination } = await documentRequestService.listDocumentRequests({
      user: req.user,
      ...req.query,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Document requests retrieved',
      data: { requests },
      meta: { pagination },
    });
  } catch (err) {
    return next(err);
  }
}

async function getById(req, res, next) {
  try {
    const requestRecord = await documentRequestService.getDocumentRequestById({
      user: req.user,
      id: req.params.id,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Document request retrieved',
      data: { request: requestRecord },
    });
  } catch (err) {
    return next(err);
  }
}

async function cancel(req, res, next) {
  try {
    const requestRecord = await documentRequestService.cancelDocumentRequest({
      holderUser: req.user,
      id: req.params.id,
      reason: req.body?.reason,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Document request cancelled',
      data: { request: requestRecord },
    });
  } catch (err) {
    return next(err);
  }
}

async function respond(req, res, next) {
  try {
    const requestRecord = await documentRequestService.respondToAdditionalInfo({
      holderUser: req.user,
      id: req.params.id,
      payload: req.body,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Updated information submitted to issuer',
      data: { request: requestRecord },
    });
  } catch (err) {
    return next(err);
  }
}

async function assign(req, res, next) {
  try {
    const requestRecord = await documentRequestService.assignPersonnel({
      issuerUser: req.user,
      id: req.params.id,
      payload: req.body,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Request assigned to issuer officer',
      data: { request: requestRecord },
    });
  } catch (err) {
    return next(err);
  }
}

async function review(req, res, next) {
  try {
    const requestRecord = await documentRequestService.reviewDocumentRequest({
      issuerUser: req.user,
      id: req.params.id,
      payload: req.body,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Document request review status updated',
      data: { request: requestRecord },
    });
  } catch (err) {
    return next(err);
  }
}

async function prepareIssuance(req, res, next) {
  try {
    const prepared = await documentRequestService.prepareRequestIssuance({
      issuerUser: req.user,
      id: req.params.id,
      payload: req.body,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Credential commitment prepared for MetaMask signing and on-chain registration',
      data: { prepared },
    });
  } catch (err) {
    return next(err);
  }
}

async function finalizeIssuance(req, res, next) {
  try {
    const result = await documentRequestService.finalizeRequestIssuance({
      issuerUser: req.user,
      id: req.params.id,
      payload: req.body,
      file: req.file || null,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 201,
      message: 'Official credential issued, encrypted on IPFS, and registered on blockchain',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listAuthorizedIssuers,
  getStats,
  create,
  list,
  getById,
  cancel,
  respond,
  assign,
  review,
  prepareIssuance,
  finalizeIssuance,
};
