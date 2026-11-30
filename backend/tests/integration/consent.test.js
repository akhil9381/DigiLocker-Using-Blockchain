'use strict';

process.env.NODE_ENV = 'test';

const request = require('supertest');
const { ethers } = require('ethers');

const env = require('../../src/config/env');
const { connectDB, disconnectDB } = require('../../src/config/db');
const app = require('../../src/app');
const { User } = require('../../src/models/User');
const { Document } = require('../../src/models/Document');
const { Credential } = require('../../src/models/Credential');
const { ConsentShare } = require('../../src/models/ConsentShare');
const AuditLog = require('../../src/models/AuditLog');
const ipfsService = require('../../src/services/ipfs.service');
const { getBlockchainContext } = require('../../src/config/blockchain');

function getTestMongoUri(baseUri) {
  const parsed = new URL(baseUri);
  parsed.pathname = '/digilocker_zkp_test';
  return parsed.toString();
}

describe('User Consent Sharing & Selective Disclosure Integration Tests', () => {
  const uploadedCids = [];
  let provider;
  let authorizedSigner;

  beforeAll(async () => {
    await connectDB(getTestMongoUri(env.MONGO_URI));
    await Promise.all([
      User.syncIndexes(),
      Document.syncIndexes(),
      Credential.syncIndexes(),
      ConsentShare.syncIndexes(),
      AuditLog.syncIndexes(),
    ]);

    const ctx = getBlockchainContext();
    provider = ctx.provider;
    authorizedSigner = await provider.getSigner(1);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Document.deleteMany({}),
      Credential.deleteMany({}),
      ConsentShare.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    for (const cid of uploadedCids) {
      await ipfsService.unpinCid(cid);
    }
    await Promise.all([
      User.deleteMany({}),
      Document.deleteMany({}),
      Credential.deleteMany({}),
      ConsentShare.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);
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

  it('enforces document consent isolation, maxAccessCount limits, instant revocation, and expiration', async () => {
    const owner = await registerAndLink({
      fullName: 'Consent Owner',
      email: 'owner-consent@example.com',
      password: 'Password123',
      role: 'USER',
    });

    const verifierA = await registerAndLink({
      fullName: 'Verifier Alpha',
      email: 'verifier-a@corp.com',
      password: 'Password123',
      role: 'VERIFIER',
    });

    const verifierB = await registerAndLink({
      fullName: 'Verifier Beta',
      email: 'verifier-b@corp.com',
      password: 'Password123',
      role: 'VERIFIER',
    });

    const plaintext = Buffer.from('CONSENT_SHARED_DOCUMENT_PAYLOAD_2026', 'utf8');
    const upRes = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${owner.token}`)
      .field('title', 'Tax Statement 2026')
      .field('category', 'FINANCIAL')
      .attach('file', plaintext, { filename: 'tax-2026.txt', contentType: 'text/plain' });

    expect(upRes.status).toBe(201);
    const doc = upRes.body.data.document;
    uploadedCids.push(doc.ipfsCid);

    // 1. Grant 1-time consent to Verifier A
    const grantRes = await request(app)
      .post('/api/v1/consents')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        verifierEmail: 'verifier-a@corp.com',
        resourceType: 'DOCUMENT',
        documentId: doc.id,
        purpose: 'Loan income verification',
        expiresInHours: 24,
        maxAccessCount: 1,
      });

    expect(grantRes.status).toBe(201);
    const consent1 = grantRes.body.data.consent;

    // 2. Unrelated Verifier B is rejected
    const bDenied = await request(app)
      .get(`/api/v1/consents/${consent1.id}/document`)
      .set('Authorization', `Bearer ${verifierB.token}`);
    expect(bDenied.status).toBe(403);

    // 3. Verifier A accesses shared decrypted document once
    const aFirst = await request(app)
      .get(`/api/v1/consents/${consent1.id}/document`)
      .set('Authorization', `Bearer ${verifierA.token}`);
    expect(aFirst.status).toBe(200);
    expect(aFirst.headers['x-document-sha256']).toBe(doc.fileHash);
    expect(Buffer.from(aFirst.text, 'utf8').equals(plaintext)).toBe(true);

    const accessAudit = await AuditLog.findOne({
      action: 'CONSENT_DOCUMENT_ACCESSED',
      resourceId: consent1.id,
    });
    expect(accessAudit).toBeTruthy();

    // 4. Second access exceeds maxAccessCount -> 410 Gone
    const aSecond = await request(app)
      .get(`/api/v1/consents/${consent1.id}/document`)
      .set('Authorization', `Bearer ${verifierA.token}`);
    expect(aSecond.status).toBe(410);
    expect(aSecond.body.error.code).toBe('CONSENT_LIMIT_REACHED');

    // 5. Grant second consent and revoke immediately
    const grant2 = await request(app)
      .post('/api/v1/consents')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        verifierEmail: 'verifier-a@corp.com',
        resourceType: 'DOCUMENT',
        documentId: doc.id,
        purpose: 'Secondary audit check',
        expiresInHours: 12,
      });
    const consent2 = grant2.body.data.consent;

    const revokeRes = await request(app)
      .delete(`/api/v1/consents/${consent2.id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.data.consent.status).toBe('REVOKED');

    const afterRevoke = await request(app)
      .get(`/api/v1/consents/${consent2.id}/document`)
      .set('Authorization', `Bearer ${verifierA.token}`);
    expect(afterRevoke.status).toBe(403);
    expect(afterRevoke.body.error.code).toBe('CONSENT_REVOKED');

    // 6. Grant third consent and simulate expiry in DB -> 410 Gone
    const grant3 = await request(app)
      .post('/api/v1/consents')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        verifierEmail: 'verifier-a@corp.com',
        resourceType: 'DOCUMENT',
        documentId: doc.id,
        purpose: 'Time-bound check',
        expiresInHours: 1,
      });
    const consent3 = grant3.body.data.consent;

    await ConsentShare.findByIdAndUpdate(consent3.id, {
      expiresAt: new Date(Date.now() - 60 * 1000),
    });

    const afterExpire = await request(app)
      .get(`/api/v1/consents/${consent3.id}/document`)
      .set('Authorization', `Bearer ${verifierA.token}`);
    expect(afterExpire.status).toBe(410);
    expect(afterExpire.body.error.code).toBe('CONSENT_EXPIRED');
  });

  it('enforces selective attribute disclosure for shared credentials and never leaks salt', async () => {
    const issuer = await registerAndLink(
      {
        fullName: 'NIT Registrar',
        email: 'consent-issuer@nit.edu',
        password: 'Password123',
        role: 'ISSUER',
        institutionName: 'National Institute of Technology',
      },
      authorizedSigner
    );

    const holder = await registerAndLink({
      fullName: 'Alice Selective',
      email: 'alice-sel@example.com',
      password: 'Password123',
      role: 'USER',
    });

    const verifier = await registerAndLink({
      fullName: 'Bank Verifier',
      email: 'kyc@bank.com',
      password: 'Password123',
      role: 'VERIFIER',
    });

    const prep = await request(app)
      .post('/api/v1/credentials/prepare')
      .set('Authorization', `Bearer ${issuer.token}`)
      .send({
        subjectEmail: 'alice-sel@example.com',
        credentialType: 'AGE_VERIFICATION',
        title: 'Citizen Identity Credential',
        attributes: { fullName: 'Alice Selective', birthYear: 2001, country: 'India' },
      });
    expect(prep.status).toBe(200);
    const { prepared } = prep.body.data;

    const { deployment, abis } = getBlockchainContext();
    const credContract = new ethers.Contract(
      deployment.contracts.CredentialRegistry,
      abis.CredentialRegistry,
      authorizedSigner
    );
    const tx = await credContract.issueCredential(
      prepared.commitment,
      prepared.subjectHash,
      prepared.schemaHash,
      prepared.expiresAtUnix
    );
    const receipt = await tx.wait();

    const issued = await request(app)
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
        txHash: receipt.hash,
      });
    expect(issued.status).toBe(201);
    const credId = issued.body.data.credential.id;

    // Validator explicitly blocks requesting disclosure of salt
    const saltAttempt = await request(app)
      .post('/api/v1/consents')
      .set('Authorization', `Bearer ${holder.token}`)
      .send({
        verifierEmail: 'kyc@bank.com',
        resourceType: 'CREDENTIAL',
        credentialId: credId,
        allowedAttributes: ['fullName', 'salt'],
        purpose: 'KYC check',
      });
    expect(saltAttempt.status).toBe(400);

    // Grant selective disclosure of ONLY fullName (withholding birthYear and country)
    const consentRes = await request(app)
      .post('/api/v1/consents')
      .set('Authorization', `Bearer ${holder.token}`)
      .send({
        verifierEmail: 'kyc@bank.com',
        resourceType: 'CREDENTIAL',
        credentialId: credId,
        allowedAttributes: ['fullName'],
        purpose: 'Verify legal name without disclosing DOB',
        expiresInHours: 24,
      });
    expect(consentRes.status).toBe(201);
    const consentId = consentRes.body.data.consent.id;

    const sharedRes = await request(app)
      .get(`/api/v1/consents/${consentId}/credential`)
      .set('Authorization', `Bearer ${verifier.token}`);
    expect(sharedRes.status).toBe(200);
    expect(sharedRes.body.data.onChain.active).toBe(true);
    expect(sharedRes.body.data.disclosedAttributes).toEqual({ fullName: 'Alice Selective' });
    expect(sharedRes.body.data.disclosedAttributes.birthYear).toBeUndefined();
    expect(sharedRes.body.data.disclosedAttributes.country).toBeUndefined();
    expect(sharedRes.body.data.disclosedAttributes.salt).toBeUndefined();
  });
});
