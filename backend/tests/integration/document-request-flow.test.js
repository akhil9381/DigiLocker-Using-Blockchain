'use strict';

process.env.NODE_ENV = 'test';

const request = require('supertest');
const env = require('../../src/config/env');
const { connectDB, disconnectDB } = require('../../src/config/db');
const app = require('../../src/app');
const { User } = require('../../src/models/User');
const { Document } = require('../../src/models/Document');
const { Credential } = require('../../src/models/Credential');
const { DocumentRequest } = require('../../src/models/DocumentRequest');
const { Notification } = require('../../src/models/Notification');
const AuditLog = require('../../src/models/AuditLog');
const ipfsService = require('../../src/services/ipfs.service');
const { getBlockchainContext } = require('../../src/config/blockchain');

function getTestMongoUri(baseUri) {
  const parsed = new URL(baseUri);
  parsed.pathname = '/digilocker_zkp_test';
  return parsed.toString();
}

describe('Issuer-Based Document Request & Issuance Workflow Integration Tests', () => {
  const uploadedCids = [];
  let provider;
  let authorizedSigner;
  let unauthorizedSigner;

  async function clearAllCollections() {
    await Promise.all([
      User.deleteMany({}),
      Document.deleteMany({}),
      Credential.deleteMany({}),
      DocumentRequest.deleteMany({}),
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
      DocumentRequest.syncIndexes(),
      Notification.syncIndexes(),
      AuditLog.syncIndexes(),
    ]);
    await clearAllCollections();

    const ctx = getBlockchainContext();
    provider = ctx.provider;
    authorizedSigner = await provider.getSigner(1);
    unauthorizedSigner = await provider.getSigner(2);
  });

  beforeEach(async () => {
    await clearAllCollections();
  });

  afterAll(async () => {
    for (const cid of uploadedCids) {
      await ipfsService.unpinCid(cid).catch(() => {});
    }
    await clearAllCollections();
    await disconnectDB();
  });

  async function registerAndOptionallyLinkWallet(payload, signer = null) {
    const reg = await request(app).post('/api/v1/auth/register').send(payload);
    expect(reg.status).toBe(201);
    const { token, user } = reg.body.data;
    if (!signer) return { token, user };

    const address = await signer.getAddress();
    const ch = await request(app)
      .post('/api/v1/auth/wallet/challenge')
      .set('Authorization', `Bearer ${token}`);
    expect(ch.status).toBe(200);
    const sig = await signer.signMessage(ch.body.data.message);
    const link = await request(app)
      .post('/api/v1/auth/wallet')
      .set('Authorization', `Bearer ${token}`)
      .send({ walletAddress: address, signature: sig });
    expect(link.status).toBe(200);
    return { token, user: link.body.data.user };
  }

  it('runs complete issuer request lifecycle: discovery, encrypted IDs, review, approval, signed issuance, encrypted PDF on IPFS, notifications, and manual upload coexistence', async () => {
    const issuer = await registerAndOptionallyLinkWallet(
      {
        fullName: 'NIT Academic Registrar',
        email: 'docreq-issuer@nit.edu',
        password: 'Password123',
        role: 'ISSUER',
        institutionName: 'National Institute of Technology',
        institutionRegistrationId: 'REG-NIT-2026',
        institutionType: 'UNIVERSITY',
        authorizedDocumentTypes: ['DEGREE_CERTIFICATE', 'MARKSHEET'],
      },
      authorizedSigner
    );

    const rogueIssuer = await registerAndOptionallyLinkWallet(
      {
        fullName: 'Fake Institute',
        email: 'docreq-rogue@fake.edu',
        password: 'Password123',
        role: 'ISSUER',
        institutionName: 'Rogue College',
        institutionType: 'COLLEGE',
      },
      unauthorizedSigner
    );

    const holder = await registerAndOptionallyLinkWallet({
      fullName: 'Aarav Holder',
      email: 'docreq-holder@example.com',
      password: 'Password123',
      role: 'USER',
    });

    const otherHolder = await registerAndOptionallyLinkWallet({
      fullName: 'Other Citizen',
      email: 'docreq-other@example.com',
      password: 'Password123',
      role: 'USER',
    });

    // 1. Issuer discovery excludes unauthorized issuer and filters by documentType
    const issuersRes = await request(app)
      .get('/api/v1/document-requests/issuers?documentType=DEGREE_CERTIFICATE')
      .set('Authorization', `Bearer ${holder.token}`);
    expect(issuersRes.status).toBe(200);
    expect(issuersRes.body.data.issuers.length).toBe(1);
    expect(issuersRes.body.data.issuers[0].id).toBe(issuer.user.id);

    // 2. Privacy guard rejects raw 12-digit Aadhaar numbers
    const aadhaarReject = await request(app)
      .post('/api/v1/document-requests')
      .set('Authorization', `Bearer ${holder.token}`)
      .send({
        issuerId: issuer.user.id,
        documentCategory: 'EDUCATION',
        documentType: 'DEGREE_CERTIFICATE',
        identificationDetails: {
          rollNumber: '1234 5678 9012',
          registrationNumber: 'REG2025-88',
        },
        supportingInformation: {
          universityName: 'National Institute of Technology',
          degree: 'B.Tech CS',
          graduationYear: '2025',
        },
      });
    expect(aadhaarReject.status).toBe(400);

    // 3. Submit request for cancellation flow first
    const cancelCreate = await request(app)
      .post('/api/v1/document-requests')
      .set('Authorization', `Bearer ${holder.token}`)
      .send({
        issuerId: issuer.user.id,
        documentCategory: 'EDUCATION',
        documentType: 'MARKSHEET',
        identificationDetails: {
          rollNumber: 'NIT21CS099',
          registrationNumber: 'REG2021999',
        },
        supportingInformation: {
          universityName: 'National Institute of Technology',
          semester: 'Semester 8',
          examinationYear: '2025',
        },
      });
    expect(cancelCreate.status).toBe(201);
    const cancelRes = await request(app)
      .patch(`/api/v1/document-requests/${cancelCreate.body.data.request.id}/cancel`)
      .set('Authorization', `Bearer ${holder.token}`)
      .send({ reason: 'Submitted wrong semester' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.request.status).toBe('CANCELLED');

    // 4. Submit main Degree Certificate request
    const createRes = await request(app)
      .post('/api/v1/document-requests')
      .set('Authorization', `Bearer ${holder.token}`)
      .send({
        issuerId: issuer.user.id,
        documentCategory: 'EDUCATION',
        documentType: 'DEGREE_CERTIFICATE',
        identificationDetails: {
          rollNumber: 'NIT21CS042',
          registrationNumber: 'REG-NIT-2021-042',
          enrollmentNumber: 'ENR-8842',
        },
        supportingInformation: {
          universityName: 'National Institute of Technology',
          studentName: 'Aarav Holder',
          degree: 'B.Tech Computer Science',
          branch: 'Computer Science & Engineering',
          graduationYear: '2025',
        },
        description: 'Official degree certificate for employment background check',
      });
    expect(createRes.status).toBe(201);
    const reqObj = createRes.body.data.request;
    expect(reqObj.requestId).toMatch(/^DOCREQ-/);
    expect(reqObj.status).toBe('PENDING');
    expect(reqObj.identificationDetails.rollNumber).toBe('NIT21CS042');

    // Raw DB check: sensitive IDs must be encrypted at rest, never stored in plaintext fields
    const rawMongoDoc = await DocumentRequest.findById(reqObj.id).lean();
    expect(JSON.stringify(rawMongoDoc)).not.toContain('REG-NIT-2021-042');
    expect(rawMongoDoc.primaryIdentifierMasked).toBe('******S042');

    // 5. RBAC isolation: otherHolder & rogueIssuer get 403
    const otherGet = await request(app)
      .get(`/api/v1/document-requests/${reqObj.id}`)
      .set('Authorization', `Bearer ${otherHolder.token}`);
    expect(otherGet.status).toBe(403);

    const rogueGet = await request(app)
      .get(`/api/v1/document-requests/${reqObj.id}`)
      .set('Authorization', `Bearer ${rogueIssuer.token}`);
    expect(rogueGet.status).toBe(403);

    // 6. Issuer search by masked identification detail via HMAC lookupHashes
    const searchByReg = await request(app)
      .get('/api/v1/document-requests?search=REG-NIT-2021-042')
      .set('Authorization', `Bearer ${issuer.token}`);
    expect(searchByReg.status).toBe(200);
    expect(searchByReg.body.data.requests.length).toBe(1);
    expect(searchByReg.body.data.requests[0].id).toBe(reqObj.id);

    // 7. Assign personnel
    const assignRes = await request(app)
      .patch(`/api/v1/document-requests/${reqObj.id}/assign`)
      .set('Authorization', `Bearer ${issuer.token}`)
      .send({
        name: 'Dr. Priya Nair',
        email: 'priya.nair@nit.edu',
        roleTitle: 'Assistant Registrar',
      });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.request.status).toBe('UNDER_REVIEW');
    expect(assignRes.body.data.request.assignedPersonnel.name).toBe('Dr. Priya Nair');

    // 8. Request additional information
    const infoReqRes = await request(app)
      .patch(`/api/v1/document-requests/${reqObj.id}/review`)
      .set('Authorization', `Bearer ${issuer.token}`)
      .send({
        status: 'ADDITIONAL_INFO_REQUIRED',
        additionalInfoRequested: 'Confirm thesis specialization track in branch field.',
        issuerRemarks: 'Pending specialization note',
      });
    expect(infoReqRes.status).toBe(200);
    expect(infoReqRes.body.data.request.status).toBe('ADDITIONAL_INFO_REQUIRED');

    // 9. Holder responds with updated details
    const respondRes = await request(app)
      .patch(`/api/v1/document-requests/${reqObj.id}/respond`)
      .set('Authorization', `Bearer ${holder.token}`)
      .send({
        supportingInformation: {
          branch: 'Computer Science & Engineering (AI Track)',
        },
        holderResponseNote: 'Updated branch with approved AI specialization track.',
      });
    expect(respondRes.status).toBe(200);
    expect(respondRes.body.data.request.status).toBe('UNDER_REVIEW');
    expect(respondRes.body.data.request.supportingInformation.branch).toBe(
      'Computer Science & Engineering (AI Track)'
    );

    // 10. Approval without manual verification checklist must be rejected
    const autoApproveBlocked = await request(app)
      .patch(`/api/v1/document-requests/${reqObj.id}/review`)
      .set('Authorization', `Bearer ${issuer.token}`)
      .send({
        status: 'APPROVED',
        recordsChecked: false,
        identityConfirmed: false,
      });
    expect(autoApproveBlocked.status).toBe(400);

    // 11. Manual verification approval succeeds
    const approveRes = await request(app)
      .patch(`/api/v1/document-requests/${reqObj.id}/review`)
      .set('Authorization', `Bearer ${issuer.token}`)
      .send({
        status: 'APPROVED',
        recordsChecked: true,
        identityConfirmed: true,
        verifiedBy: 'Dr. Priya Nair',
        issuerRemarks: 'Verified against NIT 2025 convocation register.',
      });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.request.status).toBe('APPROVED');
    expect(approveRes.body.data.request.verificationChecklist.recordsChecked).toBe(true);

    // 12. Prepare issuance + EIP-191 signature + on-chain CredentialRegistry tx + finalize issuance
    const prepRes = await request(app)
      .post(`/api/v1/document-requests/${reqObj.id}/prepare-issuance`)
      .set('Authorization', `Bearer ${issuer.token}`)
      .send({
        title: 'B.Tech Computer Science Official Degree',
        attributes: {
          degree: 'B.Tech Computer Science & Engineering (AI Track)',
          graduationYear: 2025,
          cgpa: 9.12,
          rollNumber: 'NIT21CS042',
        },
      });
    expect(prepRes.status).toBe(200);
    const { prepared } = prepRes.body.data;
    const issuerSignature = await authorizedSigner.signMessage(prepared.signatureMessage);

    const { credentialRegistry } = getBlockchainContext();
    const tx = await credentialRegistry
      .connect(authorizedSigner)
      .issueCredential(
        prepared.commitment,
        prepared.subjectHash,
        prepared.schemaHash,
        prepared.expiresAtUnix || 0
      );
    const receipt = await tx.wait();

    const finalizeRes = await request(app)
      .post(`/api/v1/document-requests/${reqObj.id}/finalize-issuance`)
      .set('Authorization', `Bearer ${issuer.token}`)
      .send({
        title: prepared.title,
        attributes: prepared.attributes,
        salt: prepared.salt,
        commitment: prepared.commitment,
        subjectHash: prepared.subjectHash,
        schemaHash: prepared.schemaHash,
        txHash: receipt.hash,
        issuerSignature,
      });
    expect(finalizeRes.status).toBe(201);
    expect(finalizeRes.body.data.request.status).toBe('ISSUED');
    expect(finalizeRes.body.data.document.source).toBe('ISSUER_ISSUED');
    expect(finalizeRes.body.data.document.anchoredOnChain).toBe(true);
    expect(finalizeRes.body.data.credential.issuerSignature).toBe(issuerSignature);

    const issuedDocId = finalizeRes.body.data.document.id;
    const issuedCredId = finalizeRes.body.data.credential.id;
    uploadedCids.push(finalizeRes.body.data.document.ipfsCid);

    // 13. Post-issuance modifications and duplicate issuance must fail cleanly
    const postEditBlocked = await request(app)
      .patch(`/api/v1/document-requests/${reqObj.id}/review`)
      .set('Authorization', `Bearer ${issuer.token}`)
      .send({ status: 'REJECTED', issuerRemarks: 'Attempted tamper after issuance' });
    expect(postEditBlocked.status).toBe(409);

    // 14. Issued PDF certificate is decryptable, downloadable, and passes integrity verification
    const dlIssued = await request(app)
      .get(`/api/v1/documents/${issuedDocId}/download`)
      .set('Authorization', `Bearer ${holder.token}`);
    expect(dlIssued.status).toBe(200);
    expect(dlIssued.headers['content-type']).toContain('application/pdf');

    const integrityRes = await request(app)
      .get(`/api/v1/documents/${issuedDocId}/verify-integrity`)
      .set('Authorization', `Bearer ${holder.token}`);
    expect(integrityRes.status).toBe(200);
    expect(integrityRes.body.data.verified).toBe(true);
    expect(integrityRes.body.data.onChainAnchored).toBe(true);

    // 15. Holder retains full manual upload workflow coexisting with source filter
    const manualUpload = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${holder.token}`)
      .field('title', 'Holder Utility Bill')
      .field('category', 'IDENTITY')
      .attach('file', Buffer.from('%PDF-1.4\n%manual-test\n', 'utf8'), {
        filename: 'utility-bill.pdf',
        contentType: 'application/pdf',
      });
    expect(manualUpload.status).toBe(201);
    expect(manualUpload.body.data.document.source).toBe('HOLDER_UPLOADED');
    uploadedCids.push(manualUpload.body.data.document.ipfsCid);

    const issuedOnlyDocs = await request(app)
      .get('/api/v1/documents?source=ISSUER_ISSUED')
      .set('Authorization', `Bearer ${holder.token}`);
    expect(issuedOnlyDocs.status).toBe(200);
    expect(issuedOnlyDocs.body.data.documents.length).toBe(1);

    const holderOnlyDocs = await request(app)
      .get('/api/v1/documents?source=HOLDER_UPLOADED')
      .set('Authorization', `Bearer ${holder.token}`);
    expect(holderOnlyDocs.status).toBe(200);
    expect(holderOnlyDocs.body.data.documents.length).toBe(1);

    // 16. Verify holder and issuer notifications were generated across lifecycle events
    const [holderNotifs, issuerNotifs] = await Promise.all([
      request(app)
        .get('/api/v1/notifications')
        .set('Authorization', `Bearer ${holder.token}`),
      request(app)
        .get('/api/v1/notifications')
        .set('Authorization', `Bearer ${issuer.token}`),
    ]);
    expect(holderNotifs.status).toBe(200);
    const holderTypes = holderNotifs.body.data.notifications.map((n) => n.type);
    expect(holderTypes).toEqual(
      expect.arrayContaining([
        'DOC_REQUEST_SUBMITTED',
        'DOC_REQUEST_INFO_REQUIRED',
        'DOC_REQUEST_APPROVED',
        'DOC_REQUEST_ISSUED',
      ])
    );

    expect(issuerNotifs.status).toBe(200);
    const issuerTypes = issuerNotifs.body.data.notifications.map((n) => n.type);
    expect(issuerTypes).toEqual(
      expect.arrayContaining([
        'DOC_REQUEST_RECEIVED',
        'DOC_REQUEST_CANCELLED',
        'DOC_REQUEST_INFO_SUBMITTED',
      ])
    );

    // 17. Credential claims still decrypt cleanly for holder
    const credDetail = await request(app)
      .get(`/api/v1/credentials/${issuedCredId}`)
      .set('Authorization', `Bearer ${holder.token}`);
    expect(credDetail.status).toBe(200);
    expect(credDetail.body.data.claims.attributes.cgpa).toBe(9.12);
    expect(credDetail.body.data.issuerSignature.valid).toBe(true);
  });
});
