'use strict';

const fs = require('fs');
const path = require('path');
const hre = require('hardhat');

async function deployOptionalVerifier(contractName) {
  const verifierPath = path.resolve(
    __dirname,
    '../contracts/verifiers',
    `${contractName}.sol`
  );
  if (!fs.existsSync(verifierPath)) {
    console.log(`[deploy] Skipping optional verifier ${contractName} (not synced yet).`);
    return null;
  }

  const Factory = await hre.ethers.getContractFactory(contractName);
  const verifier = await Factory.deploy();
  await verifier.waitForDeployment();
  return verifier.getAddress();
}

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const networkInfo = await hre.ethers.provider.getNetwork();
  const networkName = hre.network.name;

  console.log(
    `Deploying contracts on "${networkName}" (chainId: ${networkInfo.chainId}) with ${deployer.address}`
  );

  const IssuerRegistry = await hre.ethers.getContractFactory('IssuerRegistry');
  const issuerRegistry = await IssuerRegistry.deploy();
  await issuerRegistry.waitForDeployment();
  const issuerRegistryAddress = await issuerRegistry.getAddress();

  const CredentialRegistry = await hre.ethers.getContractFactory('CredentialRegistry');
  const credentialRegistry = await CredentialRegistry.deploy(issuerRegistryAddress);
  await credentialRegistry.waitForDeployment();
  const credentialRegistryAddress = await credentialRegistry.getAddress();

  const contracts = {
    IssuerRegistry: issuerRegistryAddress,
    CredentialRegistry: credentialRegistryAddress,
  };

  const ageVerifierAddr = await deployOptionalVerifier('AgeVerificationVerifier');
  if (ageVerifierAddr) contracts.AgeVerificationVerifier = ageVerifierAddr;

  const gradVerifierAddr = await deployOptionalVerifier('GraduationYearVerifier');
  if (gradVerifierAddr) contracts.GraduationYearVerifier = gradVerifierAddr;

  const cgpaVerifierAddr = await deployOptionalVerifier('CgpaVerificationVerifier');
  if (cgpaVerifierAddr) contracts.CgpaVerificationVerifier = cgpaVerifierAddr;

  const degreeVerifierAddr = await deployOptionalVerifier('DegreeVerificationVerifier');
  if (degreeVerifierAddr) contracts.DegreeVerificationVerifier = degreeVerifierAddr;

  const validityVerifierAddr = await deployOptionalVerifier('CredentialValidityVerifier');
  if (validityVerifierAddr) contracts.CredentialValidityVerifier = validityVerifierAddr;

  const deploymentDir = path.resolve(__dirname, '../deployments');
  fs.mkdirSync(deploymentDir, { recursive: true });

  const deploymentPayload = {
    network: networkName,
    chainId: Number(networkInfo.chainId),
    deployer: deployer.address,
    deployedAt: new Date().toISOString(),
    contracts,
  };

  const outFile = path.join(deploymentDir, `${networkName}.json`);
  fs.writeFileSync(outFile, `${JSON.stringify(deploymentPayload, null, 2)}\n`, 'utf8');

  console.log('Deployment complete:', deploymentPayload.contracts);
  console.log('Saved deployment file:', outFile);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
