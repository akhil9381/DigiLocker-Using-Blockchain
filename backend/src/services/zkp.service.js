'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const snarkjs = require('snarkjs');
const { VerificationLog } = require('../models/VerificationLog');
const { Credential } = require('../models/Credential');
const { ROLES } = require('../models/User');
const blockchainService = require('./blockchain.service');
const credentialService = require('./credential.service');
const { recordAudit } = require('./audit.service');
const { sha256Json } = require('../utils/hash');
const { decimalToBytes32 } = require('../utils/zkpCommitment');
const ApiError = require('../utils/ApiError');

const ARTIFACTS_DIR = path.resolve(__dirname, '../config/artifacts');
const SNARK_FIELD_SIZE =
  21888242871839275222246405745257275088548364400416034343698204186575808495617n;

const CIRCUIT_META = Object.freeze({
  ageVerification: {
    name: 'ageVerification',
    label: 'Age Threshold Proof (Groth16)',
    description: 'Proves age >= minAge without disclosing birthYear.',
    vkeyFile: 'ageVerification_verification_key.json',
    expectedSignals: 4,
    commitmentIndex: 3,
    validateSignals(signals) {
      const currentYear = Number(signals[0]);
      const minAge = Number(signals[1]);
      const nowYear = new Date().getUTCFullYear();
      const signalError =
        currentYear < nowYear - 1 || currentYear > nowYear + 1
          ? `Public currentYear (${currentYear}) must match current calendar year (${nowYear})`
          : minAge < 1 || minAge > 150
            ? `Public minAge (${minAge}) must be between 1 and 150`
            : null;
      return {
        claimSummary: { currentYear, minAge, schemaField: signals[2] },
        signalError,
      };
    },
  },
  graduationYearVerification: {
    name: 'graduationYearVerification',
    label: 'Graduation Year Threshold Proof (Groth16)',
    description: 'Proves graduationYear >= minGraduationYear without disclosing the exact year.',
    vkeyFile: 'graduationYearVerification_verification_key.json',
    expectedSignals: 4,
    commitmentIndex: 2,
    validateSignals(signals) {
      const minGraduationYear = Number(signals[0]);
      const signalError =
        minGraduationYear < 1950 || minGraduationYear > 2100
          ? `Public minGraduationYear (${minGraduationYear}) must be between 1950 and 2100`
          : null;
      return {
        claimSummary: {
          minGraduationYear,
          schemaField: signals[1],
          verifierNonce: signals[3],
        },
        signalError,
      };
    },
  },
  cgpaVerification: {
    name: 'cgpaVerification',
    label: 'CGPA Threshold Proof (Groth16)',
    description: 'Proves student CGPA >= threshold (x100 scaled) without revealing exact CGPA.',
    vkeyFile: 'cgpaVerification_verification_key.json',
    expectedSignals: 4,
    commitmentIndex: 2,
    validateSignals(signals) {
      const minCgpaScaled = Number(signals[0]);
      const signalError =
        minCgpaScaled < 0 || minCgpaScaled > 1000
          ? `Public minCgpaScaled (${minCgpaScaled}) must be between 0 and 1000`
          : null;
      return {
        claimSummary: {
          minCgpa: Number((minCgpaScaled / 100).toFixed(2)),
          minCgpaScaled,
          schemaField: signals[1],
          verifierNonce: signals[3],
        },
        signalError,
      };
    },
  },
  degreeVerification: {
    name: 'degreeVerification',
    label: 'Degree Possession Proof (Groth16)',
    description:
      'Proves possession of a valid degree credential from an authorized institution without disclosing private fields.',
    vkeyFile: 'degreeVerification_verification_key.json',
    expectedSignals: 3,
    commitmentIndex: 1,
    validateSignals(signals) {
      return {
        claimSummary: { schemaField: signals[0], verifierNonce: signals[2] },
        signalError: null,
      };
    },
  },
  credentialValidity: {
    name: 'credentialValidity',
    label: 'Credential Possession & Nonce Proof (Groth16)',
    description: 'Proves knowledge of valid credential attributes bound to a verifier nonce.',
    vkeyFile: 'credentialValidity_verification_key.json',
    expectedSignals: 3,
    commitmentIndex: 1,
    validateSignals(signals) {
      return {
        claimSummary: { schemaField: signals[0], verifierNonce: signals[2] },
        signalError: null,
      };
    },
  },
});

function loadVerificationKey(circuitName) {
  const meta = CIRCUIT_META[circuitName];
  if (!meta) {
    throw new ApiError(400, `Unsupported ZKP circuit: ${circuitName}`, 'UNSUPPORTED_CIRCUIT');
  }
  const vkeyPath = path.join(ARTIFACTS_DIR, meta.vkeyFile);
  if (!fs.existsSync(vkeyPath)) {
    throw new ApiError(
      503,
      `Verification key for "${circuitName}" is not synced yet. Run "npm run zkp:build".`,
      'ZKP_NOT_CONFIGURED'
    );
  }
  return JSON.parse(fs.readFileSync(vkeyPath, 'utf8'));
}

function getAvailableCircuits() {
  return Object.values(CIRCUIT_META).map((meta) => ({
    name: meta.name,
    label: meta.label,
    description: meta.description,
    expectedSignals: meta.expectedSignals,
    verificationKeyReady: fs.existsSync(path.join(ARTIFACTS_DIR, meta.vkeyFile)),
  }));
}

function createChallenge() {
  return {
    verifierNonce: BigInt(`0x${crypto.randomBytes(16).toString('hex')}`).toString(),
    issuedAt: new Date().toISOString(),
  };
}

function normalizeAndValidateSignals(circuitName, rawSignals) {
  const meta = CIRCUIT_META[circuitName];
  if (!meta) {
    throw new ApiError(400, `Unsupported ZKP circuit: ${circuitName}`, 'UNSUPPORTED_CIRCUIT');
  }
  if (!Array.isArray(rawSignals) || rawSignals.length !== meta.expectedSignals) {
    throw new ApiError(
      400,
      `Circuit "${circuitName}" requires exactly ${meta.expectedSignals} public signals`,
      'INVALID_SIGNAL_COUNT'
    );
  }

  const signals = rawSignals.map((s) => String(s).trim());
  for (const s of signals) {
    if (!/^\d+$/.test(s)) {
      throw new ApiError(
        400,
        'Public signals must be unsigned decimal field integers',
        'INVALID_PUBLIC_SIGNALS'
      );
    }
    const val = BigInt(s);
    if (val >= SNARK_FIELD_SIZE) {
      throw new ApiError(400, 'Public signal exceeds BN254 scalar field', 'INVALID_PUBLIC_SIGNALS');
    }
  }

  const commitmentDecimal = signals[meta.commitmentIndex];
  const commitmentBytes32 = decimalToBytes32(commitmentDecimal);
  const { claimSummary, signalError } = meta.validateSignals(signals);

  return {
    signals,
    commitmentBytes32,
    claimSummary,
    signalError,
  };
}

function pickPublicCredentialSummary(credential) {
  if (!credential) return null;
  return {
    id: credential._id.toString(),
    title: credential.title,
    credentialType: credential.credentialType,
    issuerName: credential.issuerName,
    issuerWallet: credential.issuerWallet,
    commitment: credential.commitment,
    verificationRef: credential.verificationRef || null,
    status: credential.status,
    issuedAt: credential.issuedAt,
    expiresAt: credential.expiresAt,
    revokedAt: credential.revokedAt,
    revocationReason: credential.revocationReason,
  };
}

async function verifyProof({
  verifierUser,
  circuitName,
  proof,
  publicSignals,
  verifyOnChain = false,
  req = null,
}) {
  const { signals, commitmentBytes32, claimSummary, signalError } = normalizeAndValidateSignals(
    circuitName,
    publicSignals
  );
  const proofHash = sha256Json({ circuitName, proof, publicSignals: signals });

  if (signalError) {
    const log = await VerificationLog.create({
      verifierId: verifierUser.id,
      circuitName,
      credentialCommitment: commitmentBytes32,
      proofHash,
      publicSignals: signals,
      claimSummary,
      zkpValid: false,
      onChainExists: false,
      onChainActive: false,
      onChainProofVerified: null,
      verdict: 'INVALID_PUBLIC_SIGNALS',
      reason: signalError,
    });

    await recordAudit({
      actor: verifierUser,
      action: 'ZKP_VERIFICATION_FAILED',
      resourceType: 'ZKP_PROOF',
      resourceId: log._id.toString(),
      status: 'FAILURE',
      metadata: { circuitName, commitment: commitmentBytes32, verdict: 'INVALID_PUBLIC_SIGNALS' },
      req,
    });

    return {
      valid: false,
      verdict: 'INVALID_PUBLIC_SIGNALS',
      reason: signalError,
      circuitName,
      commitment: commitmentBytes32,
      claimSummary,
      zkpValid: false,
      onChain: null,
      onChainProofVerified: null,
      issuerSignature: null,
      credential: null,
      verificationId: log._id.toString(),
    };
  }

  const vkey = loadVerificationKey(circuitName);
  let zkpValid = false;
  try {
    zkpValid = Boolean(await snarkjs.groth16.verify(vkey, signals, proof));
  } catch {
    zkpValid = false;
  }

  const [onChain, credential] = await Promise.all([
    blockchainService.verifyCredentialOnChain(commitmentBytes32),
    Credential.findOne({ commitment: commitmentBytes32 }),
  ]);

  let onChainProofVerified = null;
  if (verifyOnChain && zkpValid) {
    onChainProofVerified = await blockchainService.verifyProofOnChain({
      circuitName,
      proof,
      publicSignals: signals,
    });
  }

  let verdict = 'VALID';
  let reason = 'Groth16 proof verified and credential commitment is active on-chain';

  if (!zkpValid) {
    verdict = 'INVALID_PROOF';
    reason = 'Cryptographic Groth16 proof verification failed';
  } else if (!onChain.exists) {
    verdict = 'NOT_FOUND_ON_CHAIN';
    reason = 'Proof is mathematically valid, but commitment is not registered on-chain';
  } else if (onChain.revoked) {
    verdict = 'REVOKED_ON_CHAIN';
    reason = 'Credential has been revoked on-chain by its issuer';
  } else if (onChain.expired) {
    verdict = 'EXPIRED_ON_CHAIN';
    reason = 'Credential has expired on-chain';
  } else if (!onChain.active) {
    verdict = 'REVOKED_ON_CHAIN';
    reason = 'Credential issuer is suspended or credential is inactive on-chain';
  } else if (verifyOnChain && !onChainProofVerified) {
    verdict = 'INVALID_PROOF';
    reason = 'On-chain Groth16Verifier rejected the proof';
  }

  const valid = verdict === 'VALID';
  const issuerSignature = credential
    ? credentialService.verifyIssuerSignatureRecord(credential)
    : null;

  const verificationLog = await VerificationLog.create({
    verifierId: verifierUser.id,
    circuitName,
    credentialCommitment: commitmentBytes32,
    credentialId: credential?._id || null,
    proofHash,
    publicSignals: signals,
    claimSummary,
    zkpValid,
    onChainExists: onChain.exists,
    onChainActive: onChain.active,
    onChainProofVerified,
    verdict,
    reason,
  });

  await recordAudit({
    actor: verifierUser,
    action: valid ? 'ZKP_VERIFIED' : 'ZKP_VERIFICATION_FAILED',
    resourceType: 'ZKP_PROOF',
    resourceId: verificationLog._id.toString(),
    status: valid ? 'SUCCESS' : 'FAILURE',
    metadata: {
      circuitName,
      commitment: commitmentBytes32,
      verdict,
      onChainProofVerified,
    },
    req,
  });

  return {
    valid,
    verdict,
    reason,
    circuitName,
    commitment: commitmentBytes32,
    claimSummary,
    zkpValid,
    onChain,
    onChainProofVerified,
    issuerSignature,
    credential: pickPublicCredentialSummary(credential),
    verificationId: verificationLog._id.toString(),
  };
}

async function listVerificationLogs({ user, page = 1, limit = 20, circuitName, verdict }) {
  const filter = {};

  if (user.role === ROLES.VERIFIER) {
    filter.verifierId = user.id;
  } else if (user.role === ROLES.USER) {
    const owned = await Credential.find({ subjectId: user.id }).select('_id');
    filter.credentialId = { $in: owned.map((c) => c._id) };
  } else if (user.role === ROLES.ISSUER) {
    const issued = await Credential.find({ issuerId: user.id }).select('_id');
    filter.credentialId = { $in: issued.map((c) => c._id) };
  }

  if (circuitName) {
    filter.circuitName = circuitName;
  }
  if (verdict) {
    filter.verdict = verdict;
  }

  const skip = (page - 1) * limit;
  const [verifications, total] = await Promise.all([
    VerificationLog.find(filter)
      .populate('verifierId', 'fullName email role organizationName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    VerificationLog.countDocuments(filter),
  ]);

  return {
    verifications,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

async function getVerificationReport({ user, verificationId }) {
  const log = await VerificationLog.findById(verificationId)
    .populate('verifierId', 'fullName email role organizationName')
    .populate('credentialId');

  if (!log) {
    throw new ApiError(404, 'Verification record not found', 'VERIFICATION_NOT_FOUND');
  }

  const isVerifier = log.verifierId?._id?.toString() === user.id;
  const isSubject = log.credentialId?.subjectId?.toString() === user.id;
  const isIssuer = log.credentialId?.issuerId?.toString() === user.id;
  if (user.role !== ROLES.ADMIN && !isVerifier && !isSubject && !isIssuer) {
    throw new ApiError(403, 'You do not have access to this verification report', 'FORBIDDEN');
  }

  const liveOnChain = await blockchainService.verifyCredentialOnChain(log.credentialCommitment);
  const issuerSignature = log.credentialId
    ? credentialService.verifyIssuerSignatureRecord(log.credentialId)
    : null;

  return {
    reportGeneratedAt: new Date().toISOString(),
    verificationId: log._id.toString(),
    verifiedAt: log.createdAt,
    circuitName: log.circuitName,
    circuitLabel: CIRCUIT_META[log.circuitName]?.label || log.circuitName,
    verdict: log.verdict,
    valid: log.verdict === 'VALID',
    reason: log.reason,
    zkpValid: log.zkpValid,
    onChainProofVerified: log.onChainProofVerified,
    commitment: log.credentialCommitment,
    proofHash: log.proofHash,
    claimSummary: log.claimSummary,
    publicSignals: log.publicSignals,
    verifier: log.verifierId
      ? {
          fullName: log.verifierId.fullName,
          email: log.verifierId.email,
          organizationName: log.verifierId.organizationName || null,
        }
      : null,
    credential: pickPublicCredentialSummary(log.credentialId),
    issuerSignature,
    recordedOnChainState: {
      exists: log.onChainExists,
      active: log.onChainActive,
    },
    currentOnChainState: liveOnChain,
  };
}

module.exports = {
  CIRCUIT_META,
  getAvailableCircuits,
  createChallenge,
  verifyProof,
  listVerificationLogs,
  getVerificationReport,
};
