'use strict';

const fs = require('fs');
const path = require('path');
const hre = require('hardhat');
const { defaultDemoIssuer } = require('../config/networks');

async function main() {
  const networkName = hre.network.name;
  const deploymentFile = path.resolve(__dirname, '../deployments', `${networkName}.json`);

  if (!fs.existsSync(deploymentFile)) {
    throw new Error(`Deployment file not found: ${deploymentFile}. Run deploy first.`);
  }

  const deployment = JSON.parse(fs.readFileSync(deploymentFile, 'utf8'));
  const signers = await hre.ethers.getSigners();
  const admin = signers[0];

  const issuerRegistry = await hre.ethers.getContractAt(
    'IssuerRegistry',
    deployment.contracts.IssuerRegistry,
    admin
  );

  const candidates = [];
  if (signers[1]) {
    candidates.push({
      address: signers[1].address,
      name: defaultDemoIssuer.name,
      metadataURI: defaultDemoIssuer.metadataURI,
    });
  }

  if (process.env.SEED_ISSUER_ADDRESS) {
    candidates.push({
      address: process.env.SEED_ISSUER_ADDRESS.trim(),
      name: process.env.SEED_ISSUER_NAME || 'Custom Authorized Issuer',
      metadataURI: process.env.SEED_ISSUER_URI || '',
    });
  }

  for (const candidate of candidates) {
    const alreadyAuthorized = await issuerRegistry.isAuthorizedIssuer(candidate.address);
    if (alreadyAuthorized) {
      console.log(`[seed] Issuer already active: ${candidate.address}`);
      continue;
    }

    const tx = await issuerRegistry.registerIssuer(
      candidate.address,
      candidate.name,
      candidate.metadataURI
    );
    await tx.wait();
    console.log(`[seed] Registered issuer: ${candidate.address} (${candidate.name})`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
