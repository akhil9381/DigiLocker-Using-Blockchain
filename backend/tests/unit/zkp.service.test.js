'use strict';

process.env.NODE_ENV = 'test';

const path = require('path');
const fs = require('fs');
const {
  computeCredentialCommitment,
  decimalToBytes32,
  bytes32ToDecimal,
} = require('../../src/utils/zkpCommitment');
const zkpService = require('../../src/services/zkp.service');
const blockchainService = require('../../src/services/blockchain.service');
const { VerificationLog } = require('../../src/models/VerificationLog');
const { Credential } = require('../../src/models/Credential');
const AuditLog = require('../../src/models/AuditLog');

const ageBuilder = require('../../../zkp/inputs/builders/ageInputBuilder');
const academicBuilders = require('../../../zkp/inputs/builders/academicInputBuilders');
const { generateProof } = require('../../../zkp/prover/generateProof');

describe('zkpCommitment & zkpService unit tests', () => {
  afterAll(async () => {
    if (globalThis.curve_bn128) {
      await globalThis.curve_bn128.terminate();
    }
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('computes deterministic Poseidon(3) and Poseidon(5) academic commitments and bytes32 conversions', () => {
    const resA = computeCredentialCommitment({
      credentialType: 'AGE_VERIFICATION',
      attributes: { birthYear: 2001, fullName: 'Alice' },
      salt: '999888777',
    });
    const resB = computeCredentialCommitment({
      credentialType: 'AGE_VERIFICATION',
      attributes: { birthYear: 2001, fullName: 'Alice' },
      salt: '999888777',
    });

    expect(resA.commitmentScheme).toBe('POSEIDON_3_AGE');
    expect(resA.commitmentDecimal).toBe(resB.commitmentDecimal);
    expect(resA.commitmentBytes32).toMatch(/^0x[a-f0-9]{64}$/);
    expect(decimalToBytes32(resA.commitmentDecimal)).toBe(resA.commitmentBytes32);
    expect(bytes32ToDecimal(resA.commitmentBytes32)).toBe(resA.commitmentDecimal);

    const acadA = computeCredentialCommitment({
      credentialType: 'DEGREE_CERTIFICATE',
      attributes: { degree: 'B.Tech CS', graduationYear: 2025, cgpa: 8.75 },
      salt: '123456789012345',
    });
    const acadB = computeCredentialCommitment({
      credentialType: 'DEGREE_CERTIFICATE',
      attributes: { cgpa: 8.75, graduationYear: 2025, degree: 'B.Tech CS' },
      salt: '123456789012345',
    });

    expect(acadA.commitmentScheme).toBe('POSEIDON_5_ACADEMIC');
    expect(acadA.cgpaScaled).toBe('875');
    expect(acadA.graduationYear).toBe('2025');
    expect(acadA.commitmentDecimal).toBe(acadB.commitmentDecimal);

    const builderInput = academicBuilders.buildCgpaInput({
      attributes: { degree: 'B.Tech CS', graduationYear: 2025, cgpa: 8.75 },
      salt: '123456789012345',
      minCgpa: 8.0,
      verifierNonce: '998877',
    });
    expect(builderInput.credentialCommitment).toBe(acadA.commitmentDecimal);
  });

  it('evaluates VALID, REVOKED_ON_CHAIN, NOT_FOUND_ON_CHAIN, and INVALID_PUBLIC_SIGNALS verdicts', async () => {
    const ageVkeyExists = fs.existsSync(
      path.resolve(__dirname, '../../src/config/artifacts/ageVerification_verification_key.json')
    );
    if (!ageVkeyExists) {
      return;
    }

    const salt = '12345678901234567890';
    const commit = computeCredentialCommitment({
      credentialType: 'AGE_VERIFICATION',
      attributes: { birthYear: 2000 },
      salt,
    });
    const currentYear = new Date().getUTCFullYear();
    const input = ageBuilder.buildAgeVerificationInput({
      birthYear: 2000,
      salt,
      currentYear,
      minAge: 18,
      schemaField: commit.schemaField,
      credentialCommitment: commit.commitmentDecimal,
    });
    const { proof, publicSignals } = await generateProof('ageVerification', input);

    jest.spyOn(VerificationLog, 'create').mockImplementation(async (doc) => ({
      _id: '65f000000000000000000001',
      ...doc,
    }));
    jest.spyOn(AuditLog, 'create').mockResolvedValue({});
    jest.spyOn(Credential, 'findOne').mockResolvedValue(null);

    const verifierUser = { id: '65f000000000000000000099', email: 'v@corp.com', role: 'VERIFIER' };

    // 1. VALID
    jest.spyOn(blockchainService, 'verifyCredentialOnChain').mockResolvedValueOnce({
      exists: true,
      active: true,
      revoked: false,
      expired: false,
      issuer: '0x70997970c51812dc3a010c7d01b50e0d17dc79c8',
      issuedAt: 1700000000,
      expiresAt: 0,
    });
    const validRes = await zkpService.verifyProof({
      verifierUser,
      circuitName: 'ageVerification',
      proof,
      publicSignals,
    });
    expect(validRes.valid).toBe(true);
    expect(validRes.verdict).toBe('VALID');

    // 2. REVOKED_ON_CHAIN
    jest.spyOn(blockchainService, 'verifyCredentialOnChain').mockResolvedValueOnce({
      exists: true,
      active: false,
      revoked: true,
      expired: false,
      issuer: '0x70997970c51812dc3a010c7d01b50e0d17dc79c8',
      issuedAt: 1700000000,
      expiresAt: 0,
    });
    const revokedRes = await zkpService.verifyProof({
      verifierUser,
      circuitName: 'ageVerification',
      proof,
      publicSignals,
    });
    expect(revokedRes.valid).toBe(false);
    expect(revokedRes.verdict).toBe('REVOKED_ON_CHAIN');

    // 3. NOT_FOUND_ON_CHAIN
    jest.spyOn(blockchainService, 'verifyCredentialOnChain').mockResolvedValueOnce({
      exists: false,
      active: false,
      revoked: false,
      expired: false,
      issuer: null,
      issuedAt: null,
      expiresAt: null,
    });
    const notFoundRes = await zkpService.verifyProof({
      verifierUser,
      circuitName: 'ageVerification',
      proof,
      publicSignals,
    });
    expect(notFoundRes.valid).toBe(false);
    expect(notFoundRes.verdict).toBe('NOT_FOUND_ON_CHAIN');

    // 4. INVALID_PUBLIC_SIGNALS (forged year 1990)
    const badYearSignals = [...publicSignals];
    badYearSignals[0] = '1990';
    const badYearRes = await zkpService.verifyProof({
      verifierUser,
      circuitName: 'ageVerification',
      proof,
      publicSignals: badYearSignals,
    });
    expect(badYearRes.valid).toBe(false);
    expect(badYearRes.verdict).toBe('INVALID_PUBLIC_SIGNALS');
  });

  it('evaluates CGPA, Graduation Year, and Degree Possession Groth16 proofs in zkpService', async () => {
    const cgpaVkeyExists = fs.existsSync(
      path.resolve(__dirname, '../../src/config/artifacts/cgpaVerification_verification_key.json')
    );
    if (!cgpaVkeyExists) {
      return;
    }

    const attributes = { degree: 'B.Tech CSE', graduationYear: 2025, cgpa: 8.65 };
    const salt = '443322110099887766';
    const commit = computeCredentialCommitment({
      credentialType: 'DEGREE_CERTIFICATE',
      attributes,
      salt,
    });

    const cgpaInput = academicBuilders.buildCgpaInput({
      attributes,
      salt,
      minCgpa: 8.0,
      verifierNonce: '551122',
      schemaField: commit.schemaField,
      credentialCommitment: commit.commitmentDecimal,
    });
    const { proof, publicSignals } = await generateProof('cgpaVerification', cgpaInput);

    jest.spyOn(VerificationLog, 'create').mockImplementation(async (doc) => ({
      _id: '65f000000000000000000002',
      ...doc,
    }));
    jest.spyOn(AuditLog, 'create').mockResolvedValue({});
    jest.spyOn(Credential, 'findOne').mockResolvedValue(null);
    jest.spyOn(blockchainService, 'verifyCredentialOnChain').mockResolvedValue({
      exists: true,
      active: true,
      revoked: false,
      expired: false,
      issuer: '0x70997970c51812dc3a010c7d01b50e0d17dc79c8',
      issuedAt: 1700000000,
      expiresAt: 0,
    });

    const verifierUser = { id: '65f000000000000000000099', email: 'v@corp.com', role: 'VERIFIER' };
    const result = await zkpService.verifyProof({
      verifierUser,
      circuitName: 'cgpaVerification',
      proof,
      publicSignals,
    });
    expect(result.valid).toBe(true);
    expect(result.claimSummary.minCgpa).toBe(8);
  });
});
