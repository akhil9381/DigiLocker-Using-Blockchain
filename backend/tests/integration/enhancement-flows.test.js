'use strict';

process.env.NODE_ENV = 'test';

const bcrypt = require('bcryptjs');
const request = require('supertest');
const { ethers } = require('ethers');

const env = require('../../src/config/env');
const { connectDB, disconnectDB } = require('../../src/config/db');
const app = require('../../src/app');
const { User, ROLES, ISSUER_APPROVAL_STATUS } = require('../../src/models/User');
const { Document } = require('../../src/models/Document');
const { Credential } = require('../../src/models/Credential');
const { ConsentShare } = require('../../src/models/ConsentShare');
const { VerificationRequest } = require('../../src/models/VerificationRequest');
const { VerificationLog } = require('../../src/models/VerificationLog');
const { Notification } = require('../../src/models/Notification');
const AuditLog = require('../../src/models/AuditLog');
const ipfsService = require('../../src/services/ipfs.service');
const { getBlockchainContext } = require('../../src/config/blockchain');
const {
  buildGraduationYearInput,
  buildCgpaInput,
  buildDegreeInput,
} = require('../../../zkp/inputs/builders/academicInputBuilders');
const { generateProof } = require('../../../zkp/prover/generateProof');

function getTestMongoUri(baseUri) {
  const parsed = new URL(baseUri);
  parsed.pathname = '/digilocker_zkp_test';
  return parsed.toString();
}

describe('Platform Enhancements End-to-End Integration Tests', () => {
  const uploadedCids = [];
  let provider;
  let authorizedSigner;

  async function clearAllCollections() {
    await Promise.all([
      User.deleteMany({}),
      Document.deleteMany({}),
      Credential.deleteMany({}),
      ConsentShare.deleteMany({}),
      VerificationRequest.deleteMany({}),
      VerificationLog.deleteMany({}),
      Notification.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);
  }

  beforeAll(async () => {
    await connectDB(getTestMongoUri(env.MONGO_URI));
    await Promise.all([
      User.syncIndexes(),
      Document.syncIndexes(),
      Credential.syncIndexes(),
      ConsentShare.syncIndexes(),
      VerificationRequest.syncIndexes(),
      VerificationLog.syncIndexes(),
      Notification.syncIndexes(),
      AuditLog.syncIndexes(),
    ]);
    await clearAllCollections();

    const ctx = getBlockchainContext();
    provider = ctx.provider;
    authorizedSigner = await provider.getSigner(1);
  });

  beforeEach(async () => {
    await clearAllCollections();
  });

  afterAll(async () => {
    for (const cid of uploadedCids) {
      await ipfsService.unpinCid(cid);
    }
    await clearAllCollections();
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

  async function createAdminToken() {
    const passwordHash = await bcrypt.hash('AdminPass123', 10);
    await User.create({
      fullName: 'Root Admin',
      email: 'admin-enh@digilocker.local',
      passwordHash,
      role: ROLES.ADMIN,
      issuerApprovalStatus: ISSUER_APPROVAL_STATUS.NOT_APPLICABLE,
      isActive: true,
    });
    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'admin-enh@digilocker.local',
      password: 'AdminPass123',
    });
    expect(res.status).toBe(200);
    return res.body.data.token;
  }

  it('supports profile updates, password change, NoSQL sanitization, document preview, anchoring & history', async () => {
    const holder = await registerAndLink({
      fullName: 'Doc Owner',
      email: 'doc-enh@example.com',
      password: 'Password123',
      role: 'USER',
    });

    // NoSQL operator injection sanitized away cleanly (validation fails instead of querying $ne)
    const injectedLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: { $ne: '' }, password: 'Password123' });
    expect(injectedLogin.status).toBe(400);

    // Profile update + password change
    const profRes = await request(app)
      .patch('/api/v1/auth/profile')
      .set('Authorization', `Bearer ${holder.token}`)
      .send({ fullName: 'Doc Owner Updated', phone: '+91-9999999999', bio: 'Graduate Engineer' });
    expect(profRes.status).toBe(200);
    expect(profRes.body.data.user.fullName).toBe('Doc Owner Updated');

    const pwRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${holder.token}`)
      .send({ currentPassword: 'Password123', newPassword: 'NewPassword456' });
    expect(pwRes.status).toBe(200);

    const relogin = await request(app).post('/api/v1/auth/login').send({
      email: 'doc-enh@example.com',
      password: 'NewPassword456',
    });
    expect(relogin.status).toBe(200);
    const freshToken = relogin.body.data.token;

    // Upload document in EMPLOYMENT category
    const payloadBuf = Buffer.from('EXPERIENCE_LETTER_ACME_2025', 'utf8');
    const upRes = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${freshToken}`)
      .field('title', 'Acme Employment Letter')
      .field('category', 'EMPLOYMENT')
      .attach('file', payloadBuf, { filename: 'experience.txt', contentType: 'text/plain' });
    expect(upRes.status).toBe(201);
    const doc = upRes.body.data.document;
    uploadedCids.push(doc.ipfsCid);

    // Inline preview
    const previewRes = await request(app)
      .get(`/api/v1/documents/${doc.id}/preview`)
      .set('Authorization', `Bearer ${freshToken}`);
    expect(previewRes.status).toBe(200);
    expect(previewRes.headers['content-disposition']).toContain('inline');
    expect(previewRes.text).toBe('EXPERIENCE_LETTER_ACME_2025');

    // Anchor hash on-chain using CredentialRegistry.registerDocumentHash
    const metaRes = await request(app)
      .get(`/api/v1/documents/${doc.id}`)
      .set('Authorization', `Bearer ${freshToken}`);
    expect(metaRes.status).toBe(200);
    const { documentHashBytes32, ownerHashBytes32 } = metaRes.body.data.document;

    const { deployment, abis } = getBlockchainContext();
    const holderSigner = await provider.getSigner(3);
    const credContract = new ethers.Contract(
      deployment.contracts.CredentialRegistry,
      abis.CredentialRegistry,
      holderSigner
    );
    const anchorTx = await credContract.registerDocumentHash(
      documentHashBytes32,
      ownerHashBytes32
    );
    const anchorReceipt = await anchorTx.wait();

    const anchorApi = await request(app)
      .post(`/api/v1/documents/${doc.id}/anchor`)
      .set('Authorization', `Bearer ${freshToken}`)
      .send({ txHash: anchorReceipt.hash });
    expect(anchorApi.status).toBe(200);
    expect(anchorApi.body.data.document.anchoredOnChain).toBe(true);

    // Verify integrity checks both IPFS decryption hash & on-chain anchor
    const integrityRes = await request(app)
      .get(`/api/v1/documents/${doc.id}/verify-integrity`)
      .set('Authorization', `Bearer ${freshToken}`);
    expect(integrityRes.status).toBe(200);
    expect(integrityRes.body.data.verified).toBe(true);
    expect(integrityRes.body.data.onChainAnchored).toBe(true);

    // Access history contains upload, preview, anchor, integrity check
    const historyRes = await request(app)
      .get(`/api/v1/documents/${doc.id}/history`)
      .set('Authorization', `Bearer ${freshToken}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data.history.length).toBeGreaterThanOrEqual(4);
  });

  it('supports academic Poseidon(5) issuance, signature, IPFS attachment, QR verification, academic ZKP & bulk issuance', async () => {
    const issuer = await registerAndLink(
      {
        fullName: 'NIT Academic Office',
        email: 'academic@nit.edu',
        password: 'Password123',
        role: 'ISSUER',
        institutionName: 'National Institute of Technology',
      },
      authorizedSigner
    );

    const alice = await registerAndLink({
      fullName: 'Alice Graduate',
      email: 'alice-grad@example.com',
      password: 'Password123',
      role: 'USER',
    });

    const bob = await registerAndLink({
      fullName: 'Bob Graduate',
      email: 'bob-grad@example.com',
      password: 'Password123',
      role: 'USER',
    });

    const recruiter = await registerAndLink({
      fullName: 'TechCorp Recruiter',
      email: 'hr@techcorp.com',
      password: 'Password123',
      role: 'VERIFIER',
      organizationName: 'TechCorp Global',
    });

    // 1. Prepare DEGREE_CERTIFICATE (uses Poseidon(5)) + Issuer digital signature
    const prepRes = await request(app)
      .post('/api/v1/credentials/prepare')
      .set('Authorization', `Bearer ${issuer.token}`)
      .send({
        subjectEmail: alice.user.email,
        credentialType: 'DEGREE_CERTIFICATE',
        title: 'B.Tech Computer Science Degree',
        attributes: {
          degree: 'B.Tech Computer Science',
          graduationYear: 2025,
          cgpa: 8.85,
        },
      });
    expect(prepRes.status).toBe(200);
    const { prepared } = prepRes.body.data;
    expect(prepared.zkpInputs.commitmentScheme).toBe('POSEIDON_5_ACADEMIC');
    expect(prepared.signatureMessage).toBeTruthy();

    const issuerSignature = await authorizedSigner.signMessage(prepared.signatureMessage);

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
        issuerSignature,
        txHash: issueReceipt.hash,
      });
    expect(recordRes.status).toBe(201);
    const cred = recordRes.body.data.credential;
    expect(cred.verificationRef).toHaveLength(32);

    // 2. Attach encrypted certificate file to credential on IPFS & download as holder
    const certFile = Buffer.from('%PDF-1.4 MOCK DEGREE CERTIFICATE', 'utf8');
    const attachRes = await request(app)
      .post(`/api/v1/credentials/${cred.id}/attachment`)
      .set('Authorization', `Bearer ${issuer.token}`)
      .attach('file', certFile, { filename: 'degree.pdf', contentType: 'application/pdf' });
    expect(attachRes.status).toBe(200);
    uploadedCids.push(attachRes.body.data.credential.attachmentIpfsCid);

    const dlAttach = await request(app)
      .get(`/api/v1/credentials/${cred.id}/attachment`)
      .set('Authorization', `Bearer ${alice.token}`);
    expect(dlAttach.status).toBe(200);
    expect(dlAttach.body.equals(certFile)).toBe(true);

    // 3. Verifier checks credential authenticity via opaque QR verification reference (no PII leaked)
    const qrRes = await request(app)
      .get(`/api/v1/credentials/qr/${cred.verificationRef}`)
      .set('Authorization', `Bearer ${recruiter.token}`);
    expect(qrRes.status).toBe(200);
    expect(qrRes.body.data.verified).toBe(true);
    expect(qrRes.body.data.verdict).toBe('VALID');
    expect(qrRes.body.data.issuerSignature).toEqual({ present: true, valid: true });
    expect(qrRes.body.data.credential.encryptedClaims).toBeUndefined();

    // 4. Alice generates ALL 3 academic ZKP proofs and verifies them off-chain & on-chain
    const detailRes = await request(app)
      .get(`/api/v1/credentials/${cred.id}`)
      .set('Authorization', `Bearer ${alice.token}`);
    const { claims } = detailRes.body.data;

    const gradInput = buildGraduationYearInput({
      graduationYear: claims.zkpInputs.graduationYear,
      cgpaScaled: claims.zkpInputs.cgpaScaled,
      degreeHashField: claims.zkpInputs.degreeHashField,
      salt: claims.salt,
      minGraduationYear: 2023,
      schemaField: claims.zkpInputs.schemaField,
      credentialCommitment: claims.zkpInputs.commitmentDecimal,
      verifierNonce: '10101',
    });
    const gradProof = await generateProof('graduationYearVerification', gradInput);
    const verifyGrad = await request(app)
      .post('/api/v1/zkp/verify')
      .set('Authorization', `Bearer ${recruiter.token}`)
      .send({
        circuitName: 'graduationYearVerification',
        proof: gradProof.proof,
        publicSignals: gradProof.publicSignals,
        verifyOnChain: true,
      });
    expect(verifyGrad.status).toBe(200);
    expect(verifyGrad.body.data.valid).toBe(true);
    expect(verifyGrad.body.data.onChainProofVerified).toBe(true);

    const cgpaInput = buildCgpaInput({
      graduationYear: claims.zkpInputs.graduationYear,
      cgpaScaled: claims.zkpInputs.cgpaScaled,
      degreeHashField: claims.zkpInputs.degreeHashField,
      salt: claims.salt,
      minCgpa: 8.0,
      schemaField: claims.zkpInputs.schemaField,
      credentialCommitment: claims.zkpInputs.commitmentDecimal,
      verifierNonce: '20202',
    });
    const cgpaProof = await generateProof('cgpaVerification', cgpaInput);
    const verifyCgpa = await request(app)
      .post('/api/v1/zkp/verify')
      .set('Authorization', `Bearer ${recruiter.token}`)
      .send({
        circuitName: 'cgpaVerification',
        proof: cgpaProof.proof,
        publicSignals: cgpaProof.publicSignals,
        verifyOnChain: true,
      });
    expect(verifyCgpa.status).toBe(200);
    expect(verifyCgpa.body.data.valid).toBe(true);
    expect(verifyCgpa.body.data.claimSummary.minCgpa).toBe(8);

    const degInput = buildDegreeInput({
      graduationYear: claims.zkpInputs.graduationYear,
      cgpaScaled: claims.zkpInputs.cgpaScaled,
      degreeHashField: claims.zkpInputs.degreeHashField,
      salt: claims.salt,
      schemaField: claims.zkpInputs.schemaField,
      credentialCommitment: claims.zkpInputs.commitmentDecimal,
      verifierNonce: '30303',
    });
    const degProof = await generateProof('degreeVerification', degInput);
    const verifyDeg = await request(app)
      .post('/api/v1/zkp/verify')
      .set('Authorization', `Bearer ${recruiter.token}`)
      .send({
        circuitName: 'degreeVerification',
        proof: degProof.proof,
        publicSignals: degProof.publicSignals,
        verifyOnChain: true,
      });
    expect(verifyDeg.status).toBe(200);
    expect(verifyDeg.body.data.valid).toBe(true);

    // Downloadable verification report
    const reportRes = await request(app)
      .get(`/api/v1/zkp/reports/${verifyCgpa.body.data.verificationId}`)
      .set('Authorization', `Bearer ${recruiter.token}`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.data.report.verdict).toBe('VALID');

    // 5. Verification Request + Notification + User ZKP Approval Flow
    const createReqRes = await request(app)
      .post('/api/v1/verification-requests')
      .set('Authorization', `Bearer ${recruiter.token}`)
      .send({
        userEmail: alice.user.email,
        requestedType: 'ZKP_CGPA',
        zkpParameters: { minCgpa: 8.5 },
        purpose: 'Senior Graduate Hiring Minimum CGPA Check',
        expiresInHours: 24,
      });
    expect(createReqRes.status).toBe(201);
    const reqItem = createReqRes.body.data.request;
    expect(reqItem.verifierNonce).toBeTruthy();

    // Alice checks unread notification
    const notifRes = await request(app)
      .get('/api/v1/notifications?unreadOnly=true')
      .set('Authorization', `Bearer ${alice.token}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.unreadCount).toBeGreaterThanOrEqual(1);

    // Alice generates proof bound to reqItem.verifierNonce & approves request
    const reqCgpaInput = buildCgpaInput({
      graduationYear: claims.zkpInputs.graduationYear,
      cgpaScaled: claims.zkpInputs.cgpaScaled,
      degreeHashField: claims.zkpInputs.degreeHashField,
      salt: claims.salt,
      minCgpa: 8.5,
      schemaField: claims.zkpInputs.schemaField,
      credentialCommitment: claims.zkpInputs.commitmentDecimal,
      verifierNonce: reqItem.verifierNonce,
    });
    const reqProof = await generateProof('cgpaVerification', reqCgpaInput);

    const approveReqRes = await request(app)
      .post(`/api/v1/verification-requests/${reqItem.id}/approve`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({
        circuitName: 'cgpaVerification',
        proof: reqProof.proof,
        publicSignals: reqProof.publicSignals,
        verifyOnChain: true,
      });
    expect(approveReqRes.status).toBe(200);
    expect(approveReqRes.body.data.request.status).toBe('APPROVED');
    expect(approveReqRes.body.data.request.responseVerificationLogId.verdict).toBe('VALID');

    // 6. Bulk issuance for Alice & Bob in 1 batch transaction
    const bulkPrepRes = await request(app)
      .post('/api/v1/credentials/bulk/prepare')
      .set('Authorization', `Bearer ${issuer.token}`)
      .send({
        items: [
          {
            subjectEmail: alice.user.email,
            credentialType: 'ENROLLMENT_CERTIFICATE',
            title: 'Alice Enrollment 2025',
            attributes: { enrollmentNumber: 'NIT-21-001', program: 'B.Tech' },
          },
          {
            subjectEmail: bob.user.email,
            credentialType: 'MARKSHEET',
            title: 'Bob Final Marksheet',
            attributes: { degree: 'B.Tech ECE', graduationYear: 2025, cgpa: 8.1 },
          },
        ],
      });
    expect(bulkPrepRes.status).toBe(200);
    const prepItems = bulkPrepRes.body.data.items;
    expect(prepItems).toHaveLength(2);

    const batchTx = await credContract.issueCredentialsBatch(
      prepItems.map((i) => i.commitment),
      prepItems.map((i) => i.subjectHash),
      prepItems.map((i) => i.schemaHash),
      prepItems.map((i) => i.expiresAtUnix)
    );
    const batchReceipt = await batchTx.wait();

    const bulkRecord = await request(app)
      .post('/api/v1/credentials/bulk')
      .set('Authorization', `Bearer ${issuer.token}`)
      .send({
        txHash: batchReceipt.hash,
        items: prepItems.map((i) => ({
          subjectEmail: i.subjectEmail,
          credentialType: i.credentialType,
          title: i.title,
          attributes: i.attributes,
          salt: i.salt,
          commitment: i.commitment,
          subjectHash: i.subjectHash,
          schemaHash: i.schemaHash,
        })),
      });
    expect(bulkRecord.status).toBe(201);
    expect(bulkRecord.body.data.credentials).toHaveLength(2);

    // Analytics & student search for issuer
    const analyticsRes = await request(app)
      .get('/api/v1/credentials/analytics')
      .set('Authorization', `Bearer ${issuer.token}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.totalIssued).toBe(3);

    const studentSearch = await request(app)
      .get('/api/v1/credentials/students?search=bob')
      .set('Authorization', `Bearer ${issuer.token}`);
    expect(studentSearch.status).toBe(200);
    expect(studentSearch.body.data.students).toHaveLength(1);
  });

  it('enforces Admin RBAC, issuer approval workflow, user activation, and monitoring endpoints', async () => {
    const adminToken = await createAdminToken();
    const pendingIssuer = await registerAndLink({
      fullName: 'Pending College',
      email: 'pending@college.edu',
      password: 'Password123',
      role: 'ISSUER',
      institutionName: 'Pending College of Engineering',
    });
    const citizen = await registerAndLink({
      fullName: 'Regular Citizen',
      email: 'cit-adm@example.com',
      password: 'Password123',
      role: 'USER',
    });

    // Non-admin receives 403
    const nonAdmin = await request(app)
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${citizen.token}`);
    expect(nonAdmin.status).toBe(403);

    // Admin inspects analytics, approves pending issuer, toggles user status
    const analytics = await request(app)
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.analytics.issuerApprovals.pending).toBe(1);

    const approveIssuer = await request(app)
      .patch(`/api/v1/admin/issuers/${pendingIssuer.user.id}/approval`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED', note: 'Verified accreditation certificate' });
    expect(approveIssuer.status).toBe(200);
    expect(approveIssuer.body.data.issuer.issuerApprovalStatus).toBe('APPROVED');

    const deactivate = await request(app)
      .patch(`/api/v1/admin/users/${citizen.user.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(deactivate.status).toBe(200);
    expect(deactivate.body.data.user.isActive).toBe(false);

    const sysConfig = await request(app)
      .get('/api/v1/admin/system-config')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(sysConfig.status).toBe(200);
    expect(sysConfig.body.data.config.circuits.length).toBe(5);
  });
});
