'use strict';

const { expect } = require('chai');
const { ethers } = require('hardhat');

describe('IssuerRegistry', function () {
  async function deployFixture() {
    const [owner, issuerA, issuerB, outsider] = await ethers.getSigners();
    const IssuerRegistry = await ethers.getContractFactory('IssuerRegistry');
    const registry = await IssuerRegistry.deploy();
    await registry.waitForDeployment();
    return { registry, owner, issuerA, issuerB, outsider };
  }

  it('registers an issuer as owner and emits IssuerRegistered', async function () {
    const { registry, issuerA } = await deployFixture();

    await expect(
      registry.registerIssuer(issuerA.address, 'State University', 'ipfs://univ-meta')
    ).to.emit(registry, 'IssuerRegistered');

    expect(await registry.isAuthorizedIssuer(issuerA.address)).to.equal(true);
    const info = await registry.getIssuer(issuerA.address);
    expect(info.name).to.equal('State University');
    expect(info.metadataURI).to.equal('ipfs://univ-meta');
    expect(info.active).to.equal(true);

    const all = await registry.getAllIssuers();
    expect(all).to.deep.equal([issuerA.address]);
  });

  it('rejects non-owner registration and invalid inputs', async function () {
    const { registry, issuerA, outsider } = await deployFixture();

    await expect(
      registry.connect(outsider).registerIssuer(issuerA.address, 'Rogue Univ', '')
    ).to.be.revertedWithCustomError(registry, 'OwnableUnauthorizedAccount');

    await expect(
      registry.registerIssuer(ethers.ZeroAddress, 'Zero Addr', '')
    ).to.be.revertedWithCustomError(registry, 'ZeroAddress');

    await expect(
      registry.registerIssuer(issuerA.address, '', '')
    ).to.be.revertedWithCustomError(registry, 'EmptyName');
  });

  it('prevents duplicate active registration and supports suspending/reactivating issuers', async function () {
    const { registry, issuerA, outsider } = await deployFixture();

    await registry.registerIssuer(issuerA.address, 'State University', '');
    await expect(
      registry.registerIssuer(issuerA.address, 'State University', '')
    ).to.be.revertedWithCustomError(registry, 'IssuerAlreadyActive');

    await expect(registry.setIssuerStatus(outsider.address, false)).to.be.revertedWithCustomError(
      registry,
      'IssuerNotFound'
    );

    await expect(registry.setIssuerStatus(issuerA.address, false)).to.emit(
      registry,
      'IssuerStatusUpdated'
    );
    expect(await registry.isAuthorizedIssuer(issuerA.address)).to.equal(false);

    // Re-registering suspended issuer reactivates without duplicating list entry
    await registry.registerIssuer(issuerA.address, 'State University v2', 'ipfs://v2');
    expect(await registry.isAuthorizedIssuer(issuerA.address)).to.equal(true);
    expect(await registry.getAllIssuers()).to.have.lengthOf(1);
    const updated = await registry.getIssuer(issuerA.address);
    expect(updated.name).to.equal('State University v2');
  });

  it('supports authorizeIssuer and removeIssuerAuthorization with strict owner access control', async function () {
    const { registry, issuerB, outsider } = await deployFixture();

    await expect(
      registry.connect(outsider).authorizeIssuer(issuerB.address, 'Spoofed Org', '')
    ).to.be.revertedWithCustomError(registry, 'OwnableUnauthorizedAccount');

    await expect(
      registry.authorizeIssuer(issuerB.address, 'Global Institute', 'ipfs://global')
    ).to.emit(registry, 'IssuerAuthorized');

    expect(await registry.isAuthorizedIssuer(issuerB.address)).to.equal(true);

    await expect(
      registry.connect(outsider).removeIssuerAuthorization(issuerB.address)
    ).to.be.revertedWithCustomError(registry, 'OwnableUnauthorizedAccount');

    await expect(registry.removeIssuerAuthorization(issuerB.address)).to.emit(
      registry,
      'IssuerAuthorizationRemoved'
    );

    expect(await registry.isAuthorizedIssuer(issuerB.address)).to.equal(false);
  });
});
