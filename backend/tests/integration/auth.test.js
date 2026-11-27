'use strict';

process.env.NODE_ENV = 'test';

const bcrypt = require('bcryptjs');
const request = require('supertest');
const { ethers } = require('ethers');

const env = require('../../src/config/env');
const { connectDB, disconnectDB } = require('../../src/config/db');
const app = require('../../src/app');
const { User, ROLES } = require('../../src/models/User');
const AuditLog = require('../../src/models/AuditLog');

function getTestMongoUri(baseUri) {
  const parsed = new URL(baseUri);
  parsed.pathname = '/digilocker_zkp_test';
  return parsed.toString();
}

describe('Auth, RBAC, Wallet Linking, and Audit Integration Tests', () => {
  beforeAll(async () => {
    await connectDB(getTestMongoUri(env.MONGO_URI));
    await Promise.all([User.syncIndexes(), AuditLog.syncIndexes()]);
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), AuditLog.deleteMany({})]);
  });

  afterAll(async () => {
    await Promise.all([User.deleteMany({}), AuditLog.deleteMany({})]);
    await disconnectDB();
  });

  it('GET /api/v1/health returns 200', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
  });

  describe('Registration & Validation', () => {
    it('registers USER, ISSUER, and VERIFIER without exposing passwordHash', async () => {
      const userRes = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Alice Holder',
        email: 'alice@example.com',
        password: 'Password123',
        role: 'USER',
      });

      expect(userRes.status).toBe(201);
      expect(userRes.body.data.token).toBeTruthy();
      expect(userRes.body.data.user.role).toBe('USER');
      expect(userRes.body.data.user.passwordHash).toBeUndefined();

      const issuerRes = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Registrar Office',
        email: 'registrar@univ.edu',
        password: 'Password123',
        role: 'ISSUER',
        institutionName: 'State University',
        institutionRegistrationId: 'REG-2026-01',
      });

      expect(issuerRes.status).toBe(201);
      expect(issuerRes.body.data.user.role).toBe('ISSUER');
      expect(issuerRes.body.data.user.institutionName).toBe('State University');

      const verifierRes = await request(app).post('/api/v1/auth/register').send({
        fullName: 'HR Verifier',
        email: 'verify@company.com',
        password: 'Password123',
        role: 'VERIFIER',
      });

      expect(verifierRes.status).toBe(201);
      expect(verifierRes.body.data.user.role).toBe('VERIFIER');
    });

    it('rejects ISSUER without institutionName, weak password, ADMIN self-registration, and duplicate email', async () => {
      const noInst = await request(app).post('/api/v1/auth/register').send({
        fullName: 'No Inst',
        email: 'noinst@univ.edu',
        password: 'Password123',
        role: 'ISSUER',
      });
      expect(noInst.status).toBe(400);

      const weakPass = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Weak Pass',
        email: 'weak@example.com',
        password: 'passwordonly',
        role: 'USER',
      });
      expect(weakPass.status).toBe(400);

      const adminSelfReg = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Fake Admin',
        email: 'admin@example.com',
        password: 'Password123',
        role: 'ADMIN',
      });
      expect(adminSelfReg.status).toBe(400);

      await request(app).post('/api/v1/auth/register').send({
        fullName: 'First User',
        email: 'dup@example.com',
        password: 'Password123',
      });

      const dupRes = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Second User',
        email: 'dup@example.com',
        password: 'Password123',
      });
      expect(dupRes.status).toBe(409);
    });
  });

  describe('Login & Profile (/me)', () => {
    it('logs in valid user, rejects invalid password with audit failure, and enforces JWT on /me', async () => {
      await request(app).post('/api/v1/auth/register').send({
        fullName: 'Bob Holder',
        email: 'bob@example.com',
        password: 'Password123',
      });

      const badLogin = await request(app).post('/api/v1/auth/login').send({
        email: 'bob@example.com',
        password: 'WrongPassword1',
      });
      expect(badLogin.status).toBe(401);

      const failLog = await AuditLog.findOne({ action: 'AUTH_LOGIN_FAILED' });
      expect(failLog).toBeTruthy();
      expect(failLog.status).toBe('FAILURE');

      const goodLogin = await request(app).post('/api/v1/auth/login').send({
        email: 'bob@example.com',
        password: 'Password123',
      });
      expect(goodLogin.status).toBe(200);
      expect(goodLogin.body.data.token).toBeTruthy();

      const meUnauth = await request(app).get('/api/v1/auth/me');
      expect(meUnauth.status).toBe(401);

      const meInvalid = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer invalid.jwt.token');
      expect(meInvalid.status).toBe(401);

      const meValid = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${goodLogin.body.data.token}`);
      expect(meValid.status).toBe(200);
      expect(meValid.body.data.user.email).toBe('bob@example.com');
    });
  });

  describe('Ethereum Wallet Linking', () => {
    it('links wallet with valid signature, rejects forged signature, and prevents duplicate wallet linking', async () => {
      const regA = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Wallet User A',
        email: 'walleta@example.com',
        password: 'Password123',
      });
      const tokenA = regA.body.data.token;

      const wallet = ethers.Wallet.createRandom();
      const otherWallet = ethers.Wallet.createRandom();

      const challengeRes = await request(app)
        .post('/api/v1/auth/wallet/challenge')
        .set('Authorization', `Bearer ${tokenA}`);
      expect(challengeRes.status).toBe(200);
      const { message } = challengeRes.body.data;

      // Forged signature signed by wrong wallet
      const forgedSig = await otherWallet.signMessage(message);
      const forgedRes = await request(app)
        .post('/api/v1/auth/wallet')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ walletAddress: wallet.address, signature: forgedSig });
      expect(forgedRes.status).toBe(401);

      // Valid signature
      const validSig = await wallet.signMessage(message);
      const linkRes = await request(app)
        .post('/api/v1/auth/wallet')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ walletAddress: wallet.address, signature: validSig });
      expect(linkRes.status).toBe(200);
      expect(linkRes.body.data.user.walletAddress).toBe(wallet.address.toLowerCase());

      const linkAudit = await AuditLog.findOne({ action: 'AUTH_WALLET_LINKED' });
      expect(linkAudit).toBeTruthy();

      // Another user cannot link the same wallet
      const regB = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Wallet User B',
        email: 'walletb@example.com',
        password: 'Password123',
      });
      const tokenB = regB.body.data.token;
      const challengeB = await request(app)
        .post('/api/v1/auth/wallet/challenge')
        .set('Authorization', `Bearer ${tokenB}`);
      const sigB = await wallet.signMessage(challengeB.body.data.message);
      const dupWalletRes = await request(app)
        .post('/api/v1/auth/wallet')
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ walletAddress: wallet.address, signature: sigB });
      expect(dupWalletRes.status).toBe(409);
    });
  });

  describe('Audit Scoping & RBAC', () => {
    it('scopes /audit/logs to caller and restricts /audit/platform strictly to ADMIN', async () => {
      const userRes = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Scoped User',
        email: 'scoped1@example.com',
        password: 'Password123',
        role: 'USER',
      });
      const issuerRes = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Scoped Issuer',
        email: 'scoped2@univ.edu',
        password: 'Password123',
        role: 'ISSUER',
        institutionName: 'Tech Institute',
      });
      const verifierRes = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Scoped Verifier',
        email: 'scoped3@corp.com',
        password: 'Password123',
        role: 'VERIFIER',
      });

      const userLogs = await request(app)
        .get('/api/v1/audit/logs')
        .set('Authorization', `Bearer ${userRes.body.data.token}`);
      expect(userLogs.status).toBe(200);
      expect(userLogs.body.data.logs.length).toBe(1);
      expect(userLogs.body.data.logs[0].actorEmail).toBe('scoped1@example.com');

      for (const token of [
        userRes.body.data.token,
        issuerRes.body.data.token,
        verifierRes.body.data.token,
      ]) {
        const forbidden = await request(app)
          .get('/api/v1/audit/platform')
          .set('Authorization', `Bearer ${token}`);
        expect(forbidden.status).toBe(403);
      }

      // Seed ADMIN directly in DB
      const passwordHash = await bcrypt.hash('AdminPass123', 10);
      await User.create({
        fullName: 'System Admin',
        email: 'admin@digilocker.local',
        passwordHash,
        role: ROLES.ADMIN,
      });

      const adminLogin = await request(app).post('/api/v1/auth/login').send({
        email: 'admin@digilocker.local',
        password: 'AdminPass123',
      });
      expect(adminLogin.status).toBe(200);

      const platformLogs = await request(app)
        .get('/api/v1/audit/platform')
        .set('Authorization', `Bearer ${adminLogin.body.data.token}`);
      expect(platformLogs.status).toBe(200);
      expect(platformLogs.body.data.logs.length).toBeGreaterThanOrEqual(4);
    });
  });
});
