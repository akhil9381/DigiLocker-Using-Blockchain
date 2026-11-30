'use strict';

const { expect } = require('chai');
const { ethers } = require('hardhat');
const { time } = require('@nomicfoundation/hardhat-network-helpers');

describe('CredentialRegistry', function () {
  const sampleCommitment = ethers.keccak256(ethers.toUtf8Bytes('commitment-1'));
  const sampleSubject = ethers.keccak256(ethers.toUtf8Bytes('subject-1'));
  const sampleSchema = ethers.keccak256(ethers.toUtf8Bytes('AGE_VERIFICATION'));

  async function deployFixture() {
    const [admin, authorizedIssuer, otherIssuer, holder] = await ethers.getSigners();

    const IssuerRegistry = await ethers.getContractFactory('IssuerRegistry');
    const issuerRegistry = await IssuerRegistry.deploy();
    await issuerRegistry.waitForDeployment();

    await issuerRegistry.registerIssuer(authorizedIssuer.address, 'Tech University', '');

    const CredentialRegistry = await ethers.getContractFactory('CredentialRegistry');
    const credentialRegistry = await CredentialRegistry.deploy(await issuerRegistry.getAddress());
    await credentialRegistry.waitForDeployment();

    return { issuerRegistry, credentialRegistry, admin, authorizedIssuer, otherIssuer, holder };
  }

  it('rejects zero-address registry in constructor', async function () {
    const CredentialRegistry = await ethers.getContractFactory('CredentialRegistry');
    await expect(CredentialRegistry.deploy(ethers.ZeroAddress)).to.be.revertedWithCustomError(
      CredentialRegistry,
      'ZeroAddress'
    );
  });

  it('allows authorized issuer to issue credential and rejects unauthorized callers or duplicates', async function () {
    const { credentialRegistry, authorizedIssuer, otherIssuer } = await deployFixture();

    await expect(
      credentialRegistry
        .connect(otherIssuer)
        .issueCredential(sampleCommitment, sampleSubject, sampleSchema, 0)
    ).to.be.revertedWithCustomError(credentialRegistry, 'UnauthorizedIssuer');

    await expect(
      credentialRegistry
        .connect(authorizedIssuer)
        .issueCredential(ethers.ZeroHash, sampleSubject, sampleSchema, 0)
    ).to.be.revertedWithCustomError(credentialRegistry, 'InvalidHash');

    await expect(
      credentialRegistry
        .connect(authorizedIssuer)
        .issueCredential(sampleCommitment, sampleSubject, sampleSchema, 0)
    ).to.emit(credentialRegistry, 'CredentialIssued');

    await expect(
      credentialRegistry
        .connect(authorizedIssuer)
        .issueCredential(sampleCommitment, sampleSubject, sampleSchema, 0)
    ).to.be.revertedWithCustomError(credentialRegistry, 'CredentialAlreadyExists');

    const status = await credentialRegistry.verifyCredentialStatus(sampleCommitment);
    expect(status.exists).to.equal(true);
    expect(status.active).to.equal(true);
    expect(status.revoked).to.equal(false);
    expect(status.expired).to.equal(false);
    expect(status.issuer).to.equal(authorizedIssuer.address);
  });

  it('enforces expiry timestamps and reports expired status after deadline', async function () {
    const { credentialRegistry, authorizedIssuer } = await deployFixture();

    const latest = await time.latest();
    await expect(
      credentialRegistry
        .connect(authorizedIssuer)
        .issueCredential(sampleCommitment, sampleSubject, sampleSchema, latest)
    ).to.be.revertedWithCustomError(credentialRegistry, 'InvalidExpiry');

    const expiresAt = latest + 3600;
    await credentialRegistry
      .connect(authorizedIssuer)
      .issueCredential(sampleCommitment, sampleSubject, sampleSchema, expiresAt);

    expect(await credentialRegistry.isCredentialActive(sampleCommitment)).to.equal(true);

    await time.increaseTo(expiresAt + 1);

    const status = await credentialRegistry.verifyCredentialStatus(sampleCommitment);
    expect(status.active).to.equal(false);
    expect(status.expired).to.equal(true);
  });

  it('allows only original issuing institution to revoke and prevents double revocation', async function () {
    const { issuerRegistry, credentialRegistry, authorizedIssuer, otherIssuer } =
      await deployFixture();

    await issuerRegistry.registerIssuer(otherIssuer.address, 'Other University', '');

    await credentialRegistry
      .connect(authorizedIssuer)
      .issueCredential(sampleCommitment, sampleSubject, sampleSchema, 0);

    await expect(
      credentialRegistry.connect(otherIssuer).revokeCredential(sampleCommitment, 'Spoof attempt')
    ).to.be.revertedWithCustomError(credentialRegistry, 'NotCredentialIssuer');

    await expect(
      credentialRegistry.connect(authorizedIssuer).revokeCredential(sampleCommitment, 'Graduated')
    ).to.emit(credentialRegistry, 'CredentialRevoked');

    await expect(
      credentialRegistry.connect(authorizedIssuer).revokeCredential(sampleCommitment, 'Again')
    ).to.be.revertedWithCustomError(credentialRegistry, 'CredentialAlreadyRevoked');

    const status = await credentialRegistry.verifyCredentialStatus(sampleCommitment);
    expect(status.active).to.equal(false);
    expect(status.revoked).to.equal(true);

    const record = await credentialRegistry.getCredential(sampleCommitment);
    expect(record.revocationReason).to.equal('Graduated');
  });

  it('marks credential inactive when issuer authorization is suspended', async function () {
    const { issuerRegistry, credentialRegistry, authorizedIssuer } = await deployFixture();

    await credentialRegistry
      .connect(authorizedIssuer)
      .issueCredential(sampleCommitment, sampleSubject, sampleSchema, 0);
    expect(await credentialRegistry.isCredentialActive(sampleCommitment)).to.equal(true);

    await issuerRegistry.setIssuerStatus(authorizedIssuer.address, false);
    expect(await credentialRegistry.isCredentialActive(sampleCommitment)).to.equal(false);

    const credState = await credentialRegistry.getCredentialStatus(sampleCommitment);
    expect(credState.state).to.equal(4n); // CredentialState.ISSUER_SUSPENDED
  });

  it('supports registerCredential, verifyCredential, getCredentialStatus, and batch issuance', async function () {
    const { credentialRegistry, authorizedIssuer, otherIssuer } = await deployFixture();

    const batchCommitments = [
      ethers.keccak256(ethers.toUtf8Bytes('batch-c-1')),
      ethers.keccak256(ethers.toUtf8Bytes('batch-c-2')),
    ];
    const batchSubjects = [
      ethers.keccak256(ethers.toUtf8Bytes('batch-s-1')),
      ethers.keccak256(ethers.toUtf8Bytes('batch-s-2')),
    ];
    const batchSchemas = [sampleSchema, sampleSchema];
    const batchExpiries = [0, 0];

    await expect(
      credentialRegistry
        .connect(otherIssuer)
        .issueCredentialsBatch(batchCommitments, batchSubjects, batchSchemas, batchExpiries)
    ).to.be.revertedWithCustomError(credentialRegistry, 'UnauthorizedIssuer');

    await expect(
      credentialRegistry
        .connect(authorizedIssuer)
        .issueCredentialsBatch([], [], [], [])
    ).to.be.revertedWithCustomError(credentialRegistry, 'EmptyBatch');

    await expect(
      credentialRegistry
        .connect(authorizedIssuer)
        .issueCredentialsBatch(batchCommitments, [batchSubjects[0]], batchSchemas, batchExpiries)
    ).to.be.revertedWithCustomError(credentialRegistry, 'ArrayLengthMismatch');

    await expect(
      credentialRegistry
        .connect(authorizedIssuer)
        .issueCredentialsBatch(batchCommitments, batchSubjects, batchSchemas, batchExpiries)
    ).to.emit(credentialRegistry, 'BatchCredentialsIssued');

    const regCommit = ethers.keccak256(ethers.toUtf8Bytes('registered-alias-1'));
    await expect(
      credentialRegistry
        .connect(authorizedIssuer)
        .registerCredential(regCommit, sampleSubject, sampleSchema, 0)
    ).to.emit(credentialRegistry, 'CredentialIssued');

    const verifyTuple = await credentialRegistry.verifyCredential(regCommit);
    expect(verifyTuple.valid).to.equal(true);
    expect(verifyTuple.issuer).to.equal(authorizedIssuer.address);

    const activeState = await credentialRegistry.getCredentialStatus(batchCommitments[0]);
    expect(activeState.state).to.equal(1n); // CredentialState.ACTIVE

    await credentialRegistry
      .connect(authorizedIssuer)
      .revokeCredential(batchCommitments[0], 'Batch audit test');
    const revokedState = await credentialRegistry.getCredentialStatus(batchCommitments[0]);
    expect(revokedState.state).to.equal(2n); // CredentialState.REVOKED
  });

  it('anchors and verifies document SHA-256 hashes without storing PII on-chain', async function () {
    const { credentialRegistry, holder } = await deployFixture();
    const docHash = ethers.keccak256(ethers.toUtf8Bytes('encrypted-pdf-plaintext-digest'));
    const ownerHash = ethers.keccak256(ethers.toUtf8Bytes('user-object-id-1'));

    const missing = await credentialRegistry.verifyDocumentHash(docHash);
    expect(missing.exists).to.equal(false);

    await expect(
      credentialRegistry.connect(holder).registerDocumentHash(ethers.ZeroHash, ownerHash)
    ).to.be.revertedWithCustomError(credentialRegistry, 'InvalidHash');

    await expect(
      credentialRegistry.connect(holder).registerDocumentHash(docHash, ownerHash)
    ).to.emit(credentialRegistry, 'DocumentHashAnchored');

    const verified = await credentialRegistry.verifyDocumentHash(docHash);
    expect(verified.exists).to.equal(true);
    expect(verified.ownerHash).to.equal(ownerHash);
    expect(verified.anchoredBy).to.equal(holder.address);

    await expect(
      credentialRegistry.connect(holder).registerDocumentHash(docHash, ownerHash)
    ).to.be.revertedWithCustomError(credentialRegistry, 'DocumentAlreadyAnchored');
  });
});
