'use strict';

process.env.NODE_ENV = 'test';

const request = require('supertest');
const { ethers } = require('ethers');

const env = require('../../src/config/env');
const { connectDB, disconnectDB } = require('../../src/config/db');
const app = require('../../src/app');
const { User } = require('../../src/models/User');
const { Credential } = require('../../src/models/Credential');
const AuditLog = require('../../src/models/AuditLog');
const { getBlockchainContext } = require('../../src/config/blockchain');

function getTestMongoUri(baseUri) {
  const parsed = new URL(baseUri);
  parsed.pathname = '/digilocker_zkp_test';
  return parsed.toString();
}

describe('Blockchain Credential Issuance & Revocation Integration Tests', () => {
  let provider;
  let authorizedSigner;
  let unauthorizedSigner;

  beforeAll(async () => {
    await connectDB(getTestMongoUri(env.MONGO_URI));
    await Promise.all([User.syncIndexes(), Credential.syncIndexes(), AuditLog.syncIndexes()]);

    const ctx = getBlockchainContext();
    provider = ctx.provider;
    authorizedSigner = await provider.getSigner(1);
    unauthorizedSigner = await provider.getSigner(2);
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Credential.deleteMany({}), AuditLog.deleteMany({})]);
  });

  afterAll(async () => {
    await Promise.all([User.deleteMany({}), Credential.deleteMany({}), AuditLog.deleteMany({})]);
    await disconnectDB();
  });

  async function registerAndOptionallyLinkWallet(payload, signer = null) {
    const reg = await request(app).post('/api/v1/auth/register').send(payload);
    expect(reg.status).toBe(201);
    const { token, user } = reg.body.data;

    if (!signer) {
      return { token, user };
    }

    const address = await signer.getAddress();
    const challengeRes = await request(app)
      .post('/api/v1/auth/wallet/challenge')
      .set('Authorization', `Bearer ${token}`);
    expect(challengeRes.status).toBe(200);

    const signature = await signer.signMessage(challengeRes.body.data.message);
    const linkRes = await request(app)
      .post('/api/v1/auth/wallet')
      .set('Authorization', `Bearer ${token}`)
      .send({ walletAddress: address, signature });
    expect(linkRes.status).toBe(200);

    return { token, user: linkRes.body.data.user };
  }

  it('issues an on-chain credential, verifies commitment without leaking PII, and enforces instant revocation', async () => {
    const issuer = await registerAndOptionallyLinkWallet(
      {
        fullName: 'NIT Registrar',
        email: 'registrar@nit.edu',
        password: 'Password123',
        role: 'ISSUER',
        institutionName: 'National Institute of Technology',
      },
      authorizedSigner
    );

    const rogueIssuer = await registerAndOptionallyLinkWallet(
      {
        fullName: 'Unregistered Issuer',
        email: 'rogue@fake.edu',
        password: 'Password123',
        role: 'ISSUER',
        institutionName: 'Unregistered Org',
      },
      unauthorizedSigner
    );

    const holder = await registerAndOptionallyLinkWallet({
      fullName: 'Alice Citizen',
      email: 'alice-cred@example.com',
      password: 'Password123',
      role: 'USER',
    });

    const otherHolder = await registerAndOptionallyLinkWallet({
      fullName: 'Bob Citizen',
      email: 'bob-cred@example.com',
      password: 'Password123',
      role: 'USER',
    });

    const verifier = await registerAndOptionallyLinkWallet({
      fullName: 'Employer Verifier',
      email: 'hr@acme.com',
      password: 'Password123',
      role: 'VERIFIER',
    });

    // 1. Issuer status check
    const statusOk = await request(app)
      .get('/api/v1/credentials/issuer-status')
      .set('Authorization', `Bearer ${issuer.token}`);
    expect(statusOk.status).toBe(200);
    expect(statusOk.body.data.authorized).toBe(true);

    // 2. Unregistered issuer wallet is rejected on /prepare
    const roguePrepare = await request(app)
      .post('/api/v1/credentials/prepare')
      .set('Authorization', `Bearer ${rogueIssuer.token}`)
      .send({
        subjectEmail: 'alice-cred@example.com',
        credentialType: 'AGE_VERIFICATION',
        title: 'Age Credential',
        attributes: { birthYear: 2001, fullName: 'Alice Citizen' },
      });
    expect(roguePrepare.status).toBe(403);

    // 3. Authorized issuer prepares issuance payload
    const prepRes = await request(app)
      .post('/api/v1/credentials/prepare')
      .set('Authorization', `Bearer ${issuer.token}`)
      .send({
        subjectEmail: 'alice-cred@example.com',
        credentialType: 'AGE_VERIFICATION',
        title: 'Government Age Proof',
        attributes: { birthYear: 2001, fullName: 'Alice Citizen' },
      });
    expect(prepRes.status).toBe(200);
    const { prepared } = prepRes.body.data;
    expect(prepared.commitment).toMatch(/^0x[a-f0-9]{64}$/);
    expect(prepared.salt).toBeTruthy();

    // 4. Execute real on-chain CredentialRegistry.issueCredential transaction
    const { deployment, abis } = getBlockchainContext();
    const credentialContract = new ethers.Contract(
      deployment.contracts.CredentialRegistry,
      abis.CredentialRegistry,
      authorizedSigner
    );
    const issueTx = await credentialContract.issueCredential(
      prepared.commitment,
      prepared.subjectHash,
      prepared.schemaHash,
      prepared.expiresAtUnix
    );
    const issueReceipt = await issueTx.wait();

    // 5. Record issued credential on backend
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
    const cred = recordRes.body.data.credential;
    expect(cred.encryptedClaims).toBeUndefined();
    expect(cred.status).toBe('ACTIVE');
    expect(cred.issuanceTxHash).toBe(issueReceipt.hash.toLowerCase());

    const issuedAudit = await AuditLog.findOne({
      action: 'CREDENTIAL_ISSUED',
      resourceId: cred.id,
    });
    expect(issuedAudit).toBeTruthy();
    expect(issuedAudit.txHash).toBe(issueReceipt.hash.toLowerCase());

    // 6. Holder lists & inspects decrypted claims; another USER gets 403
    const holderList = await request(app)
      .get('/api/v1/credentials')
      .set('Authorization', `Bearer ${holder.token}`);
    expect(holderList.status).toBe(200);
    expect(holderList.body.data.credentials).toHaveLength(1);

    const holderDetail = await request(app)
      .get(`/api/v1/credentials/${cred.id}`)
      .set('Authorization', `Bearer ${holder.token}`);
    expect(holderDetail.status).toBe(200);
    expect(holderDetail.body.data.claims.attributes.birthYear).toBe(2001);
    expect(holderDetail.body.data.claims.salt).toBe(prepared.salt);
    expect(holderDetail.body.data.onChain.active).toBe(true);

    const otherForbidden = await request(app)
      .get(`/api/v1/credentials/${cred.id}`)
      .set('Authorization', `Bearer ${otherHolder.token}`);
    expect(otherForbidden.status).toBe(403);

    // 7. Verifier checks commitment status without receiving decrypted private attributes
    const verifyActive = await request(app)
      .get(`/api/v1/credentials/verify/${cred.commitment}`)
      .set('Authorization', `Bearer ${verifier.token}`);
    expect(verifyActive.status).toBe(200);
    expect(verifyActive.body.data.onChain.active).toBe(true);
    expect(verifyActive.body.data.onChain.revoked).toBe(false);
    expect(verifyActive.body.data.claims).toBeUndefined();
    expect(verifyActive.body.data.credential.encryptedClaims).toBeUndefined();

    // 8. Issuer revokes credential on-chain and syncs with backend
    const revokeTx = await credentialContract.revokeCredential(
      cred.commitment,
      'Holder requested re-issuance'
    );
    const revokeReceipt = await revokeTx.wait();

    const revokeRes = await request(app)
      .patch(`/api/v1/credentials/${cred.id}/revoke`)
      .set('Authorization', `Bearer ${issuer.token}`)
      .send({
        txHash: revokeReceipt.hash,
        reason: 'Holder requested re-issuance',
      });
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.data.credential.status).toBe('REVOKED');

    const revokeAudit = await AuditLog.findOne({
      action: 'CREDENTIAL_REVOKED',
      resourceId: cred.id,
    });
    expect(revokeAudit).toBeTruthy();
    expect(revokeAudit.txHash).toBe(revokeReceipt.hash.toLowerCase());

    // 9. Subsequent verification immediately reports active: false, revoked: true
    const verifyRevoked = await request(app)
      .get(`/api/v1/credentials/verify/${cred.commitment}`)
      .set('Authorization', `Bearer ${verifier.token}`);
    expect(verifyRevoked.status).toBe(200);
    expect(verifyRevoked.body.data.onChain.active).toBe(false);
    expect(verifyRevoked.body.data.onChain.revoked).toBe(true);
  });
});
