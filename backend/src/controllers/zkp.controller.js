'use strict';

const zkpService = require('../services/zkp.service');
const ApiResponse = require('../utils/ApiResponse');

async function getCircuits(_req, res, next) {
  try {
    const circuits = zkpService.getAvailableCircuits();
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'ZKP circuits retrieved',
      data: { circuits },
    });
  } catch (err) {
    return next(err);
  }
}

async function createChallenge(_req, res, next) {
  try {
    const challenge = zkpService.createChallenge();
    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Verifier anti-replay nonce generated',
      data: challenge,
    });
  } catch (err) {
    return next(err);
  }
}

async function verify(req, res, next) {
  try {
    const result = await zkpService.verifyProof({
      verifierUser: req.user,
      circuitName: req.body.circuitName,
      proof: req.body.proof,
      publicSignals: req.body.publicSignals,
      verifyOnChain: req.body.verifyOnChain,
      req,
    });

    return ApiResponse.success(res, {
      statusCode: 200,
      message: result.valid
        ? 'Zero-Knowledge Proof verified and credential active on-chain'
        : result.reason,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function getHistory(req, res, next) {
  try {
    const { verifications, pagination } = await zkpService.listVerificationLogs({
      user: req.user,
      ...req.query,
    });

    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Verification history retrieved',
      data: { verifications },
      meta: { pagination },
    });
  } catch (err) {
    return next(err);
  }
}

async function getReport(req, res, next) {
  try {
    const report = await zkpService.getVerificationReport({
      user: req.user,
      verificationId: req.params.id,
    });

    return ApiResponse.success(res, {
      statusCode: 200,
      message: 'Verification report generated',
      data: { report },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getCircuits,
  createChallenge,
  verify,
  getHistory,
  getReport,
};
