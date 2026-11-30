'use strict';

const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');
const env = require('./env');
const ApiError = require('../utils/ApiError');

const ARTIFACTS_DIR = path.resolve(__dirname, 'artifacts');

const VERIFIER_ARTIFACTS = Object.freeze([
  { circuit: 'ageVerification', contractName: 'AgeVerificationVerifier' },
  { circuit: 'graduationYearVerification', contractName: 'GraduationYearVerifier' },
  { circuit: 'cgpaVerification', contractName: 'CgpaVerificationVerifier' },
  { circuit: 'degreeVerification', contractName: 'DegreeVerificationVerifier' },
  { circuit: 'credentialValidity', contractName: 'CredentialValidityVerifier' },
]);

function readJsonArtifact(filename) {
  const fullPath = path.join(ARTIFACTS_DIR, filename);
  if (!fs.existsSync(fullPath)) {
    throw new ApiError(
      503,
      `Blockchain artifact "${filename}" is not synced yet. Deploy contracts and run sync:artifacts.`,
      'BLOCKCHAIN_NOT_CONFIGURED'
    );
  }
  return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
}

function readOptionalArtifact(filename) {
  const fullPath = path.join(ARTIFACTS_DIR, filename);
  if (!fs.existsSync(fullPath)) {
    return null;
  }
  return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
}

function getProvider() {
  return new ethers.JsonRpcProvider(env.BLOCKCHAIN_RPC_URL);
}

function getBlockchainContext(networkName = process.env.BLOCKCHAIN_NETWORK || 'localhost') {
  const deployment = readJsonArtifact(`deployment.${networkName}.json`);
  const issuerArtifact = readJsonArtifact('IssuerRegistry.json');
  const credentialArtifact = readJsonArtifact('CredentialRegistry.json');

  const provider = getProvider();
  const issuerRegistry = new ethers.Contract(
    deployment.contracts.IssuerRegistry,
    issuerArtifact.abi,
    provider
  );
  const credentialRegistry = new ethers.Contract(
    deployment.contracts.CredentialRegistry,
    credentialArtifact.abi,
    provider
  );

  const verifiers = {};
  const abis = {
    IssuerRegistry: issuerArtifact.abi,
    CredentialRegistry: credentialArtifact.abi,
  };

  for (const { circuit, contractName } of VERIFIER_ARTIFACTS) {
    const address = deployment.contracts?.[contractName];
    if (!address) continue;
    const artifact = readOptionalArtifact(`${contractName}.json`);
    if (!artifact) continue;
    abis[contractName] = artifact.abi;
    verifiers[circuit] = new ethers.Contract(address, artifact.abi, provider);
  }

  return {
    provider,
    deployment,
    abis,
    issuerRegistry,
    credentialRegistry,
    verifiers,
  };
}

module.exports = {
  ARTIFACTS_DIR,
  VERIFIER_ARTIFACTS,
  getProvider,
  getBlockchainContext,
};
