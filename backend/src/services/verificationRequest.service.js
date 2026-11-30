'use strict';

const crypto = require('crypto');
const {
  VerificationRequest,
  REQUEST_STATUS,
} = require('../models/VerificationRequest');
const { User, ROLES } = require('../models/User');
const { Credential } = require('../models/Credential');
const consentService = require('./consent.service');
const zkpService = require('./zkp.service');
const { createNotification } = require('./notification.service');
const { recordAudit } = require('./audit.service');
const ApiError = require('../utils/ApiError');

const ZKP_TYPE_TO_CIRCUIT = Object.freeze({
  ZKP_AGE: 'ageVerification',
  ZKP_GRADUATION_YEAR: 'graduationYearVerification',
  ZKP_CGPA: 'cgpaVerification',
  ZKP_DEGREE: 'degreeVerification',
});

async function syncExpiredRequests(baseFilter = {}) {
  await VerificationRequest.updateMany(
    {
      ...baseFilter,
      status: REQUEST_STATUS.PENDING,
      expiresAt: { $lte: new Date() },
    },
    { $set: { status: REQUEST_STATUS.EXPIRED } }
  );
}

async function createVerificationRequest({ verifierUser, payload, req = null }) {
  const targetUser = await User.findOne({
    email: payload.userEmail,
    role: ROLES.USER,
    isActive: true,
  });

  if (!targetUser) {
    throw new ApiError(
      404,
      'No active Citizen (USER) account found with that email',
      'USER_NOT_FOUND'
    );
  }

  const isZkpRequest = payload.requestedType.startsWith('ZKP_');
  const verifierNonce = isZkpRequest
    ? BigInt(`0x${crypto.randomBytes(16).toString('hex')}`).toString()
    : null;
  const expiresAt = new Date(Date.now() + Number(payload.expiresInHours || 72) * 3600 * 1000);

  const requestDoc = await VerificationRequest.create({
    verifierId: verifierUser.id,
    userId: targetUser._id,
    requestedType: payload.requestedType,
    credentialType: payload.credentialType || null,
    requestedAttributes: (payload.requestedAttributes || []).filter(
      (a) => a.toLowerCase() !== 'salt'
    ),
    zkpParameters: payload.zkpParameters || {},
    purpose: payload.purpose,
    verifierNonce,
    status: REQUEST_STATUS.PENDING,
    expiresAt,
  });

  await recordAudit({
    actor: verifierUser,
    action: 'VERIFICATION_REQUEST_CREATED',
    resourceType: 'VERIFICATION_REQUEST',
    resourceId: requestDoc._id.toString(),
    status: 'SUCCESS',
    metadata: {
      userId: targetUser._id.toString(),
      requestedType: requestDoc.requestedType,
      purpose: requestDoc.purpose,
    },
    req,
  });

  await createNotification({
    recipientId: targetUser._id,
    type: 'VERIFICATION_REQUEST',
    title: 'New Verification Request',
    message: `${verifierUser.organizationName || verifierUser.fullName} requested ${requestDoc.requestedType} verification: "${requestDoc.purpose}".`,
    resourceType: 'VERIFICATION_REQUEST',
    resourceId: requestDoc._id.toString(),
  });

  return VerificationRequest.findById(requestDoc._id)
    .populate('verifierId', 'fullName email organizationName')
    .populate('userId', 'fullName email');
}

async function listVerificationRequests({ user, page = 1, limit = 20, status, requestedType }) {
  const scopeFilter = {};
  if (user.role === ROLES.USER) {
    scopeFilter.userId = user.id;
  } else if (user.role === ROLES.VERIFIER) {
    scopeFilter.verifierId = user.id;
  }

  await syncExpiredRequests(scopeFilter);

  const filter = { ...scopeFilter };
  if (status) filter.status = status;
  if (requestedType) filter.requestedType = requestedType;

  const skip = (page - 1) * limit;
  const [requests, total] = await Promise.all([
    VerificationRequest.find(filter)
      .populate('verifierId', 'fullName email organizationName')
      .populate('userId', 'fullName email')
      .populate('responseConsentId', 'status resourceType expiresAt accessCount maxAccessCount')
      .populate('responseVerificationLogId', 'circuitName verdict reason claimSummary createdAt')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    VerificationRequest.countDocuments(filter),
  ]);

  return {
    requests,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

function assertPendingAndOwned(reqDoc, user) {
  if (!reqDoc) {
    throw new ApiError(404, 'Verification request not found', 'REQUEST_NOT_FOUND');
  }
  if (reqDoc.userId.toString() !== user.id) {
    throw new ApiError(403, 'You can only respond to verification requests addressed to you', 'FORBIDDEN');
  }
  if (reqDoc.status !== REQUEST_STATUS.PENDING) {
    throw new ApiError(
      400,
      `Verification request is already ${reqDoc.status}`,
      'REQUEST_ALREADY_RESOLVED'
    );
  }
  if (reqDoc.expiresAt <= new Date()) {
    reqDoc.status = REQUEST_STATUS.EXPIRED;
    throw new ApiError(410, 'Verification request has expired', 'REQUEST_EXPIRED');
  }
}

async function approveVerificationRequest({ ownerUser, requestId, payload, req = null }) {
  const reqDoc = await VerificationRequest.findById(requestId);
  try {
    assertPendingAndOwned(reqDoc, ownerUser);
  } catch (err) {
    if (reqDoc && reqDoc.status === REQUEST_STATUS.EXPIRED) {
      await reqDoc.save();
    }
    throw err;
  }

  const verifier = await User.findById(reqDoc.verifierId);
  if (!verifier) {
    throw new ApiError(404, 'Requesting verifier account not found', 'VERIFIER_NOT_FOUND');
  }

  if (reqDoc.requestedType === 'DOCUMENT' || reqDoc.requestedType === 'CREDENTIAL') {
    if (reqDoc.requestedType === 'DOCUMENT' && !payload.documentId) {
      throw new ApiError(400, 'Select a document to approve this request', 'DOCUMENT_REQUIRED');
    }
    if (reqDoc.requestedType === 'CREDENTIAL' && !payload.credentialId) {
      throw new ApiError(400, 'Select a credential to approve this request', 'CREDENTIAL_REQUIRED');
    }

    const consent = await consentService.createConsent({
      ownerUser,
      payload: {
        verifierEmail: verifier.email,
        resourceType: reqDoc.requestedType,
        documentId: payload.documentId,
        credentialId: payload.credentialId,
        allowedAttributes: payload.allowedAttributes ?? reqDoc.requestedAttributes ?? [],
        purpose: reqDoc.purpose,
        expiresInHours: payload.expiresInHours || 24,
        maxAccessCount: payload.maxAccessCount,
      },
      req,
    });

    reqDoc.status = REQUEST_STATUS.APPROVED;
    reqDoc.responseConsentId = consent._id || consent.id;
    reqDoc.respondedAt = new Date();
    await reqDoc.save();
  } else {
    const expectedCircuit = ZKP_TYPE_TO_CIRCUIT[reqDoc.requestedType];
    if (!expectedCircuit) {
      throw new ApiError(400, 'Unsupported ZKP request type', 'UNSUPPORTED_REQUEST_TYPE');
    }
    if (!payload.proof || !payload.publicSignals) {
      throw new ApiError(
        400,
        `Provide proof and publicSignals for ${expectedCircuit} approval`,
        'PROOF_REQUIRED'
      );
    }
    const circuitName = payload.circuitName || expectedCircuit;
    if (circuitName !== expectedCircuit) {
      throw new ApiError(
        400,
        `Request requires circuit "${expectedCircuit}", received "${circuitName}"`,
        'CIRCUIT_MISMATCH'
      );
    }

    const verifierActor = {
      id: verifier._id.toString(),
      _id: verifier._id,
      email: verifier.email,
      role: verifier.role,
    };

    const result = await zkpService.verifyProof({
      verifierUser: verifierActor,
      circuitName,
      proof: payload.proof,
      publicSignals: payload.publicSignals,
      verifyOnChain: payload.verifyOnChain ?? true,
      req,
    });

    if (!result.valid) {
      throw new ApiError(400, `ZKP verification failed: ${result.reason}`, 'ZKP_APPROVAL_FAILED');
    }

    const ownedCred = await Credential.findOne({
      commitment: result.commitment,
      subjectId: ownerUser.id,
    });
    if (!ownedCred) {
      throw new ApiError(
        403,
        'Submitted ZKP commitment does not belong to your account',
        'FORBIDDEN_CREDENTIAL'
      );
    }

    if (
      reqDoc.verifierNonce &&
      result.claimSummary?.verifierNonce &&
      String(result.claimSummary.verifierNonce) !== String(reqDoc.verifierNonce)
    ) {
      throw new ApiError(
        400,
        'Submitted proof nonce does not match this verification request challenge',
        'NONCE_MISMATCH'
      );
    }

    if (
      reqDoc.requestedType === 'ZKP_AGE' &&
      reqDoc.zkpParameters?.minAge &&
      Number(result.claimSummary?.minAge) < Number(reqDoc.zkpParameters.minAge)
    ) {
      throw new ApiError(
        400,
        `Proof minimum age (${result.claimSummary?.minAge}) is below requested threshold (${reqDoc.zkpParameters.minAge})`,
        'THRESHOLD_NOT_MET'
      );
    }

    if (
      reqDoc.requestedType === 'ZKP_GRADUATION_YEAR' &&
      reqDoc.zkpParameters?.minGraduationYear &&
      Number(result.claimSummary?.minGraduationYear) < Number(reqDoc.zkpParameters.minGraduationYear)
    ) {
      throw new ApiError(
        400,
        `Proof minimum graduation year (${result.claimSummary?.minGraduationYear}) is below requested year (${reqDoc.zkpParameters.minGraduationYear})`,
        'THRESHOLD_NOT_MET'
      );
    }

    if (
      reqDoc.requestedType === 'ZKP_CGPA' &&
      reqDoc.zkpParameters?.minCgpa !== undefined &&
      Number(result.claimSummary?.minCgpa) < Number(reqDoc.zkpParameters.minCgpa)
    ) {
      throw new ApiError(
        400,
        `Proof minimum CGPA (${result.claimSummary?.minCgpa}) is below requested CGPA (${reqDoc.zkpParameters.minCgpa})`,
        'THRESHOLD_NOT_MET'
      );
    }

    reqDoc.status = REQUEST_STATUS.APPROVED;
    reqDoc.responseVerificationLogId = result.verificationId;
    reqDoc.respondedAt = new Date();
    await reqDoc.save();
  }

  await recordAudit({
    actor: ownerUser,
    action: 'VERIFICATION_REQUEST_APPROVED',
    resourceType: 'VERIFICATION_REQUEST',
    resourceId: reqDoc._id.toString(),
    status: 'SUCCESS',
    metadata: {
      verifierId: verifier._id.toString(),
      requestedType: reqDoc.requestedType,
    },
    req,
  });

  await createNotification({
    recipientId: verifier._id,
    type: 'REQUEST_APPROVED',
    title: 'Verification Request Approved',
    message: `${ownerUser.email} approved your ${reqDoc.requestedType} verification request.`,
    resourceType: 'VERIFICATION_REQUEST',
    resourceId: reqDoc._id.toString(),
  });

  return VerificationRequest.findById(reqDoc._id)
    .populate('verifierId', 'fullName email organizationName')
    .populate('userId', 'fullName email')
    .populate('responseConsentId', 'status resourceType expiresAt accessCount maxAccessCount')
    .populate('responseVerificationLogId', 'circuitName verdict reason claimSummary createdAt');
}

async function rejectVerificationRequest({ ownerUser, requestId, reason, req = null }) {
  const reqDoc = await VerificationRequest.findById(requestId);
  try {
    assertPendingAndOwned(reqDoc, ownerUser);
  } catch (err) {
    if (reqDoc && reqDoc.status === REQUEST_STATUS.EXPIRED) {
      await reqDoc.save();
    }
    throw err;
  }

  reqDoc.status = REQUEST_STATUS.REJECTED;
  reqDoc.rejectionReason = reason || 'Declined by citizen holder';
  reqDoc.respondedAt = new Date();
  await reqDoc.save();

  await recordAudit({
    actor: ownerUser,
    action: 'VERIFICATION_REQUEST_REJECTED',
    resourceType: 'VERIFICATION_REQUEST',
    resourceId: reqDoc._id.toString(),
    status: 'SUCCESS',
    metadata: {
      verifierId: reqDoc.verifierId.toString(),
      reason: reqDoc.rejectionReason,
    },
    req,
  });

  await createNotification({
    recipientId: reqDoc.verifierId,
    type: 'REQUEST_REJECTED',
    title: 'Verification Request Declined',
    message: `${ownerUser.email} declined your ${reqDoc.requestedType} verification request.`,
    resourceType: 'VERIFICATION_REQUEST',
    resourceId: reqDoc._id.toString(),
  });

  return VerificationRequest.findById(reqDoc._id)
    .populate('verifierId', 'fullName email organizationName')
    .populate('userId', 'fullName email');
}

module.exports = {
  createVerificationRequest,
  listVerificationRequests,
  approveVerificationRequest,
  rejectVerificationRequest,
};
