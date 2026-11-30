'use strict';

const fs = require('fs');
const path = require('path');
const snarkjs = require('snarkjs');

const ARTIFACTS_DIR = path.resolve(__dirname, '../artifacts');

function loadVerificationKey(circuitName) {
  const vkeyPath = path.join(ARTIFACTS_DIR, `${circuitName}_verification_key.json`);
  if (!fs.existsSync(vkeyPath)) {
    throw new Error(
      `Verification key not found for "${circuitName}" at ${vkeyPath}. Run "npm run zkp:build" first.`
    );
  }
  return JSON.parse(fs.readFileSync(vkeyPath, 'utf8'));
}

async function verifyProof(circuitName, proof, publicSignals) {
  const vkey = loadVerificationKey(circuitName);
  return snarkjs.groth16.verify(vkey, publicSignals, proof);
}

module.exports = {
  loadVerificationKey,
  verifyProof,
};
