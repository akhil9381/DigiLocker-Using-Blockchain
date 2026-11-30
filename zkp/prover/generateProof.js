'use strict';

const fs = require('fs');
const path = require('path');
const snarkjs = require('snarkjs');

const ARTIFACTS_DIR = path.resolve(__dirname, '../artifacts');

const CIRCUIT_ARTIFACTS = Object.freeze({
  ageVerification: {
    wasm: path.join(ARTIFACTS_DIR, 'ageVerification_js', 'ageVerification.wasm'),
    zkey: path.join(ARTIFACTS_DIR, 'ageVerification_final.zkey'),
  },
  graduationYearVerification: {
    wasm: path.join(
      ARTIFACTS_DIR,
      'graduationYearVerification_js',
      'graduationYearVerification.wasm'
    ),
    zkey: path.join(ARTIFACTS_DIR, 'graduationYearVerification_final.zkey'),
  },
  cgpaVerification: {
    wasm: path.join(ARTIFACTS_DIR, 'cgpaVerification_js', 'cgpaVerification.wasm'),
    zkey: path.join(ARTIFACTS_DIR, 'cgpaVerification_final.zkey'),
  },
  degreeVerification: {
    wasm: path.join(ARTIFACTS_DIR, 'degreeVerification_js', 'degreeVerification.wasm'),
    zkey: path.join(ARTIFACTS_DIR, 'degreeVerification_final.zkey'),
  },
  credentialValidity: {
    wasm: path.join(ARTIFACTS_DIR, 'credentialValidity_js', 'credentialValidity.wasm'),
    zkey: path.join(ARTIFACTS_DIR, 'credentialValidity_final.zkey'),
  },
});

async function generateProof(circuitName, input) {
  const files = CIRCUIT_ARTIFACTS[circuitName];
  if (!files) {
    throw new Error(`Unsupported circuit: ${circuitName}`);
  }
  if (!fs.existsSync(files.wasm) || !fs.existsSync(files.zkey)) {
    throw new Error(
      `Missing compiled artifacts for "${circuitName}". Run "npm run zkp:build" first.`
    );
  }

  const { proof, publicSignals } = await snarkjs.groth16.fullProve(
    input,
    files.wasm,
    files.zkey
  );

  return { proof, publicSignals };
}

async function generateSolidityCalldata(proof, publicSignals) {
  const raw = await snarkjs.groth16.exportSolidityCallData(proof, publicSignals);
  const parsed = JSON.parse(`[${raw}]`);
  return {
    a: parsed[0],
    b: parsed[1],
    c: parsed[2],
    input: parsed[3],
  };
}

module.exports = {
  CIRCUIT_ARTIFACTS,
  generateProof,
  generateSolidityCalldata,
};
