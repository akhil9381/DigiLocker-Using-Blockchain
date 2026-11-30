'use strict';

process.env.NODE_ENV = 'test';

const request = require('supertest');
const { ethers } = require('ethers');

const env = require('../../src/config/env');
const { connectDB, disconnectDB } = require('../../src/config/db');
const app = require('../../src/app');
const { User } = require('../../src/models/User');
const { Credential } = require('../../src/models/Credential');
const { VerificationLog } = require('../../src/models/VerificationLog');
const AuditLog = require('../../src/models/AuditLog');
const { getBlockchainContext } = require('../../src/config/blockchain');
const { buildAgeVerificationInput } = require('../../../zkp/inputs/builders/ageInputBuilder');
const { generateProof } = require('../../../zkp/prover/generateProof');

function getTestMongoUri(baseUri) {
  const parsed = new URL(baseUri);
  parsed.pathname = '/digilocker_zkp_test';
  return parsed.toString();
}

describe('End-to-End ZKP Issuance, Browser-Style Proving, On-Chain Verification & Revocation', () => {
  let provider;
  let authorizedSigner;

  beforeAll(async () => {
    await connectDB(getTestMongoUri(env.MONGO_URI));
    await Promise.all([
      User.syncIndexes(),
      Credential.syncIndexes(),
      VerificationLog.syncIndexes(),
      AuditLog.syncIndexes(),
    ]);

    const ctx = getBlockchainContext();
    provider = ctx.provider;
    authorizedSigner = await provider.getSigner(1);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Credential.deleteMany({}),
      VerificationLog.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    await Promise.all([
      User.deleteMany({}),
      Credential.deleteMany({}),
      VerificationLog.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);
    if (globalThis.curve_bn128) {
      await globalThis.curve_bn128.terminate();
    }
    await disconnectDB();
  });

  async function registerAndLink(payload, signer = null) {
    const reg = await request(app).post('/api/v1/auth/register').send(payload);
    expect(reg.status).toBe(201);
    const { token, user } = reg.body.data;
    if (!signer) return { token, user };

    const address = await signer.getAddress();
    const ch = await request(app)
      .post('/api/v1/auth/wallet/challenge')
      .set('Authorization', `Bearer ${token}`);
    const sig = await signer.signMessage(ch.body.data.message);
    const link = await request(app)
      .post('/api/v1/auth/wallet')
      .set('Authorization', `Bearer ${token}`)
      .send({ walletAddress: address, signature: sig });
    expect(link.status).toBe(200);
    return { token, user: link.body.data.user };
  }

  it('proves Age >= 18 against on-chain Poseidon commitment and rejects immediately after revocation', async () => {
    const issuer = await registerAndLink(
      {
        fullName: 'NIT Registrar',
        email: 'zkp-issuer@nit.edu',
        password: 'Password123',
        role: 'ISSUER',
        institutionName: 'National Institute of Technology',
      },
      authorizedSigner
    );

    const holder = await registerAndLink({
      fullName: 'Alice ZKP',
      email: 'alice-zkp@example.com',
      password: 'Password123',
      role: 'USER',
    });

    const verifier = await registerAndLink({
      fullName: 'ACME Verifier',
      email: 'zkp-verifier@acme.com',
      password: 'Password123',
      role: 'VERIFIER',
    });

    // 1. Issuer prepares & issues AGE_VERIFICATION credential on-chain
    const prep = await request(app)
      .post('/api/v1/credentials/prepare')
      .set('Authorization', `Bearer ${issuer.token}`)
      .send({
        subjectEmail: 'alice-zkp@example.com',
        credentialType: 'AGE_VERIFICATION',
        title: 'Citizen Age Credential',
        attributes: { birthYear: 2001, fullName: 'Alice ZKP' },
      });
    expect(prep.status).toBe(200);
    const { prepared } = prep.body.data;

    const { deployment, abis } = getBlockchainContext();
    const credContract = new ethers.Contract(
      deployment.contracts.CredentialRegistry,
      abis.CredentialRegistry,
      authorizedSigner
    );
    const issueTx = await credContract.issueCredential(
      prepared.commitment,
      prepared.subjectHash,
      prepared.schemaHash,
      prepared.expiresAtUnix
    );
    const issueReceipt = await issueTx.wait();

    const recordRes = await request(app)
      .post('/api/v1/credentials')
      .set('Authorization', `Bearer ${issuer.token}`)
      .send({
        subjectEmail: prepared.subjectEmail,
        credentialType: prepared.credentialType,
        title: prepared.title,
        attributes: prepared.attributes,
        salt: prepared.salt,
        commitment: prepared.commitment,
        subjectHash: prepared.subjectHash,
        schemaHash: prepared.schemaHash,
        txHash: issueReceipt.hash,
      });
    expect(recordRes.status).toBe(201);
    const credId = recordRes.body.data.credential.id;

    // 2. Holder fetches private claims + zkpInputs and generates Groth16 proof
    const detailRes = await request(app)
      .get(`/api/v1/credentials/${credId}`)
      .set('Authorization', `Bearer ${holder.token}`);
    expect(detailRes.status).toBe(200);
    const { claims } = detailRes.body.data;

    const currentYear = new Date().getUTCFullYear();
    const circuitInput = buildAgeVerificationInput({
      birthYear: claims.attributes.birthYear,
      salt: claims.salt,
      currentYear,
      minAge: 18,
      schemaField: claims.zkpInputs.schemaField,
      credentialCommitment: claims.zkpInputs.commitmentDecimal,
    });

    const { proof, publicSignals } = await generateProof('ageVerification', circuitInput);
    expect(publicSignals).not.toContain('2001');

    // 3. Verifier submits proof with optional on-chain Groth16Verifier check
    const verifyRes = await request(app)
      .post('/api/v1/zkp/verify')
      .set('Authorization', `Bearer ${verifier.token}`)
      .send({
        circuitName: 'ageVerification',
        proof,
        publicSignals,
        verifyOnChain: true,
      });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.valid).toBe(true);
    expect(verifyRes.body.data.verdict).toBe('VALID');
    expect(verifyRes.body.data.zkpValid).toBe(true);
    expect(verifyRes.body.data.onChainProofVerified).toBe(true);

    // 4. Tampered minAge in publicSignals fails verification
    const forgedSignals = [...publicSignals];
    forgedSignals[1] = '35';
    const forgedRes = await request(app)
      .post('/api/v1/zkp/verify')
      .set('Authorization', `Bearer ${verifier.token}`)
      .send({
        circuitName: 'ageVerification',
        proof,
        publicSignals: forgedSignals,
      });
    expect(forgedRes.status).toBe(200);
    expect(forgedRes.body.data.valid).toBe(false);
    expect(forgedRes.body.data.verdict).toBe('INVALID_PROOF');

    // 5. Issuer revokes credential on-chain -> same valid Groth16 proof is rejected immediately
    const revokeTx = await credContract.revokeCredential(prepared.commitment, 'Key rotated');
    const revokeReceipt = await revokeTx.wait();

    await request(app)
      .patch(`/api/v1/credentials/${credId}/revoke`)
      .set('Authorization', `Bearer ${issuer.token}`)
      .send({ txHash: revokeReceipt.hash, reason: 'Key rotated' });

    const afterRevokeRes = await request(app)
      .post('/api/v1/zkp/verify')
      .set('Authorization', `Bearer ${verifier.token}`)
      .send({
        circuitName: 'ageVerification',
        proof,
        publicSignals,
      });
    expect(afterRevokeRes.status).toBe(200);
    expect(afterRevokeRes.body.data.valid).toBe(false);
    expect(afterRevokeRes.body.data.verdict).toBe('REVOKED_ON_CHAIN');

    // 6. Verification history is recorded and role-scoped
    const historyRes = await request(app)
      .get('/api/v1/zkp/history')
      .set('Authorization', `Bearer ${verifier.token}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data.verifications).toHaveLength(3);

    const holderHistory = await request(app)
      .get('/api/v1/audit/verifications')
      .set('Authorization', `Bearer ${holder.token}`);
    expect(holderHistory.status).toBe(200);
    expect(holderHistory.body.data.verifications).toHaveLength(3);
  });
});
