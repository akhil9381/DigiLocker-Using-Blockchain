#!/usr/bin/env node
'use strict';

/**
 * Synchronizes compiled ZKP and Blockchain build artifacts across monorepo workspaces.
 * Safe to run before builds exist: missing artifacts are logged and skipped gracefully.
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');

const PATHS = {
  zkpArtifacts: path.join(ROOT_DIR, 'zkp', 'artifacts'),
  blockchainVerifiers: path.join(ROOT_DIR, 'blockchain', 'contracts', 'verifiers'),
  blockchainDeployments: path.join(ROOT_DIR, 'blockchain', 'deployments'),
  blockchainContractArtifacts: path.join(ROOT_DIR, 'blockchain', 'artifacts', 'contracts'),
  backendArtifacts: path.join(ROOT_DIR, 'backend', 'src', 'config', 'artifacts'),
  frontendZkpPublic: path.join(ROOT_DIR, 'frontend', 'public', 'zkp'),
  frontendArtifacts: path.join(ROOT_DIR, 'frontend', 'src', 'services', 'artifacts'),
};

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function copyFileIfExists(src, dest, label) {
  if (!fs.existsSync(src)) {
    return false;
  }
  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
  console.log(`[sync] ${label}: ${path.relative(ROOT_DIR, src)} -> ${path.relative(ROOT_DIR, dest)}`);
  return true;
}

function walkFiles(dirPath, predicate) {
  if (!fs.existsSync(dirPath)) {
    return [];
  }
  const results = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath, predicate));
    } else if (predicate(entry.name, fullPath)) {
      results.push(fullPath);
    }
  }
  return results;
}

function syncZkpArtifacts() {
  if (!fs.existsSync(PATHS.zkpArtifacts)) {
    console.log('[sync] zkp/artifacts not found; skipping ZKP artifact sync.');
    return;
  }

  // 1. Solidity verifier -> blockchain/contracts/verifiers/
  const verifierFiles = walkFiles(PATHS.zkpArtifacts, (name) => name.endsWith('Verifier.sol'));
  if (verifierFiles.length === 0) {
    console.log('[sync] No Solidity verifier found in zkp/artifacts; skipping.');
  } else {
    for (const file of verifierFiles) {
      copyFileIfExists(
        file,
        path.join(PATHS.blockchainVerifiers, path.basename(file)),
        'ZKP Solidity verifier'
      );
    }
  }

  // 2. Circuit .wasm and *_final.zkey -> frontend/public/zkp/
  const wasmFiles = walkFiles(PATHS.zkpArtifacts, (name) => name.endsWith('.wasm'));
  const zkeyFiles = walkFiles(PATHS.zkpArtifacts, (name) => name.endsWith('_final.zkey'));
  for (const file of [...wasmFiles, ...zkeyFiles]) {
    copyFileIfExists(
      file,
      path.join(PATHS.frontendZkpPublic, path.basename(file)),
      'Frontend ZKP prover asset'
    );
  }

  // 3. Verification keys -> backend/src/config/artifacts/
  const vkeyFiles = walkFiles(PATHS.zkpArtifacts, (name) =>
    name.endsWith('verification_key.json')
  );
  for (const file of vkeyFiles) {
    copyFileIfExists(
      file,
      path.join(PATHS.backendArtifacts, path.basename(file)),
      'Backend ZKP verification key'
    );
  }
}

function syncBlockchainArtifacts() {
  // 4a. Deployment address files -> backend & frontend
  const deploymentFiles = walkFiles(
    PATHS.blockchainDeployments,
    (name) => name.endsWith('.json')
  );
  if (deploymentFiles.length === 0) {
    console.log('[sync] No deployment files found in blockchain/deployments; skipping.');
  } else {
    for (const file of deploymentFiles) {
      const base = `deployment.${path.basename(file)}`;
      copyFileIfExists(file, path.join(PATHS.backendArtifacts, base), 'Backend deployment');
      copyFileIfExists(file, path.join(PATHS.frontendArtifacts, base), 'Frontend deployment');
    }
  }

  // 4b. Compiled contract ABIs (excluding *.dbg.json) -> backend & frontend
  const abiFiles = walkFiles(
    PATHS.blockchainContractArtifacts,
    (name) => name.endsWith('.json') && !name.endsWith('.dbg.json')
  );
  if (abiFiles.length === 0) {
    console.log('[sync] No compiled contract ABIs found in blockchain/artifacts/contracts; skipping.');
  } else {
    for (const file of abiFiles) {
      const name = path.basename(file);
      copyFileIfExists(file, path.join(PATHS.backendArtifacts, name), 'Backend contract ABI');
      copyFileIfExists(file, path.join(PATHS.frontendArtifacts, name), 'Frontend contract ABI');
    }
  }
}

function main() {
  console.log('[sync] Starting cross-module artifact synchronization...');
  syncZkpArtifacts();
  syncBlockchainArtifacts();
  console.log('[sync] Artifact synchronization complete.');
}

main();
