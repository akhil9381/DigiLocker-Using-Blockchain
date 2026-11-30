'use strict';

const verificationRequestService = require('../services/verificationRequest.service');
const ApiResponse = require('../utils/ApiResponse');

async function create(req, res, next) {
  try {
    const requestDoc = await verificationRequestService.createVerificationRequest({
      verifierUser: req.user,
      payload: req.body,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 201,
      message: 'Verification request sent to citizen holder',
      data: { request: requestDoc },
    });
  } catch (err) {
    return next(err);
  }
}

async function list(req, res, next) {
  try {
    const { requests, pagination } = await verificationRequestService.listVerificationRequests({
      user: req.user,
      ...req.query,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Verification requests retrieved',
      data: { requests },
      meta: { pagination },
    });
  } catch (err) {
    return next(err);
  }
}

async function approve(req, res, next) {
  try {
    const requestDoc = await verificationRequestService.approveVerificationRequest({
      ownerUser: req.user,
      requestId: req.params.id,
      payload: req.body,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Verification request approved',
      data: { request: requestDoc },
    });
  } catch (err) {
    return next(err);
  }
}

async function reject(req, res, next) {
  try {
    const requestDoc = await verificationRequestService.rejectVerificationRequest({
      ownerUser: req.user,
      requestId: req.params.id,
      reason: req.body.reason,
      req,
    });
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Verification request declined',
      data: { request: requestDoc },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  create,
  list,
  approve,
  reject,
};
