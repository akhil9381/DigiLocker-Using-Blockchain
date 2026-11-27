'use strict';

process.env.NODE_ENV = 'test';

const request = require('supertest');
const env = require('../../src/config/env');
const { connectDB, disconnectDB } = require('../../src/config/db');
const app = require('../../src/app');
const { User } = require('../../src/models/User');
const { Document } = require('../../src/models/Document');
const AuditLog = require('../../src/models/AuditLog');
const ipfsService = require('../../src/services/ipfs.service');

function getTestMongoUri(baseUri) {
  const parsed = new URL(baseUri);
  parsed.pathname = '/digilocker_zkp_test';
  return parsed.toString();
}

describe('Encrypted Document Vault & IPFS Integration Tests', () => {
  const uploadedCids = [];

  beforeAll(async () => {
    await connectDB(getTestMongoUri(env.MONGO_URI));
    await Promise.all([User.syncIndexes(), Document.syncIndexes(), AuditLog.syncIndexes()]);
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Document.deleteMany({}), AuditLog.deleteMany({})]);
  });

  afterAll(async () => {
    for (const cid of uploadedCids) {
      await ipfsService.unpinCid(cid);
    }
    await Promise.all([User.deleteMany({}), Document.deleteMany({}), AuditLog.deleteMany({})]);
    await disconnectDB();
  });

  async function registerUser(email, role = 'USER', extra = {}) {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        fullName: `${role} Test`,
        email,
        password: 'Password123',
        role,
        ...extra,
      });
    return res.body.data;
  }

  it('enforces authentication, USER-only RBAC, and upload validation', async () => {
    const unauth = await request(app).get('/api/v1/documents');
    expect(unauth.status).toBe(401);

    const issuer = await registerUser('issuer-doc@univ.edu', 'ISSUER', {
      institutionName: 'Tech University',
    });
    const issuerList = await request(app)
      .get('/api/v1/documents')
      .set('Authorization', `Bearer ${issuer.token}`);
    expect(issuerList.status).toBe(403);

    const holder = await registerUser('holder-val@example.com', 'USER');

    const missingFile = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${holder.token}`)
      .field('title', 'Missing File Doc');
    expect(missingFile.status).toBe(400);

    const badMime = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${holder.token}`)
      .field('title', 'Invalid Executable')
      .attach('file', Buffer.from('MZ...'), {
        filename: 'malware.exe',
        contentType: 'application/x-msdownload',
      });
    expect(badMime.status).toBe(400);
  });

  it('encrypts before pinning to IPFS, verifies decrypted download integrity, enforces isolation, and archives', async () => {
    const ownerA = await registerUser('ownera@example.com', 'USER');
    const ownerB = await registerUser('ownerb@example.com', 'USER');

    const plaintext = Buffer.from(
      'GOVERNMENT_ID: AADHAAR-9999-SECRET-PLAINTEXT-MUST-NOT-LEAK-TO-IPFS',
      'utf8'
    );

    const uploadRes = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${ownerA.token}`)
      .field('title', 'National ID Card')
      .field('category', 'IDENTITY')
      .field('description', 'Encrypted identity credential source')
      .attach('file', plaintext, {
        filename: 'national-id.txt',
        contentType: 'text/plain',
      });

    expect(uploadRes.status).toBe(201);
    const doc = uploadRes.body.data.document;
    expect(doc.id).toBeTruthy();
    expect(doc.ipfsCid).toBeTruthy();
    expect(doc.fileHash).toHaveLength(64);
    expect(doc.encryption).toBeUndefined();
    uploadedCids.push(doc.ipfsCid);

    // Raw bytes fetched directly from IPFS must be ciphertext, never plaintext
    const rawIpfsBytes = await ipfsService.downloadBuffer(doc.ipfsCid);
    expect(rawIpfsBytes.equals(plaintext)).toBe(false);
    expect(rawIpfsBytes.toString('utf8')).not.toContain('SECRET-PLAINTEXT-MUST-NOT-LEAK');

    // Cross-user isolation: Owner B cannot view, download, or archive Owner A's document
    const bList = await request(app)
      .get('/api/v1/documents')
      .set('Authorization', `Bearer ${ownerB.token}`);
    expect(bList.status).toBe(200);
    expect(bList.body.data.documents).toHaveLength(0);

    const bGet = await request(app)
      .get(`/api/v1/documents/${doc.id}`)
      .set('Authorization', `Bearer ${ownerB.token}`);
    expect(bGet.status).toBe(403);

    const bDownload = await request(app)
      .get(`/api/v1/documents/${doc.id}/download`)
      .set('Authorization', `Bearer ${ownerB.token}`);
    expect(bDownload.status).toBe(403);

    // Owner A downloads exact decrypted plaintext with SHA-256 verification headers
    const downloadRes = await request(app)
      .get(`/api/v1/documents/${doc.id}/download`)
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(downloadRes.status).toBe(200);
    expect(downloadRes.headers['x-document-sha256']).toBe(doc.fileHash);
    expect(downloadRes.headers['x-ipfs-cid']).toBe(doc.ipfsCid);
    expect(Buffer.from(downloadRes.text, 'utf8').equals(plaintext)).toBe(true);

    const dlAudit = await AuditLog.findOne({ action: 'DOCUMENT_DOWNLOADED', resourceId: doc.id });
    expect(dlAudit).toBeTruthy();

    // Integrity tamper simulation: corrupt expected SHA-256 hash in MongoDB
    const originalHash = doc.fileHash;
    await Document.findByIdAndUpdate(doc.id, { fileHash: '0'.repeat(64) });

    const tamperedRes = await request(app)
      .get(`/api/v1/documents/${doc.id}/download`)
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(tamperedRes.status).toBe(500);
    expect(tamperedRes.body.error.code).toBe('INTEGRITY_MISMATCH');

    const failAudit = await AuditLog.findOne({
      action: 'DOCUMENT_INTEGRITY_FAILED',
      resourceId: doc.id,
    });
    expect(failAudit).toBeTruthy();
    expect(failAudit.status).toBe('FAILURE');

    // Restore hash before archive test
    await Document.findByIdAndUpdate(doc.id, { fileHash: originalHash });

    // Archive document
    const archiveRes = await request(app)
      .delete(`/api/v1/documents/${doc.id}`)
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.data.document.status).toBe('ARCHIVED');

    // Hidden from default list, present with includeArchived=true
    const activeList = await request(app)
      .get('/api/v1/documents')
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(activeList.body.data.documents).toHaveLength(0);

    const allList = await request(app)
      .get('/api/v1/documents?includeArchived=true')
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(allList.body.data.documents).toHaveLength(1);

    // Downloading archived document returns 410 Gone
    const archivedDownload = await request(app)
      .get(`/api/v1/documents/${doc.id}/download`)
      .set('Authorization', `Bearer ${ownerA.token}`);
    expect(archivedDownload.status).toBe(410);

    const archiveAudit = await AuditLog.findOne({
      action: 'DOCUMENT_ARCHIVED',
      resourceId: doc.id,
    });
    expect(archiveAudit).toBeTruthy();
  });
});
