'use strict';

const fs = require('fs');
const path = require('path');
const snarkjs = require('snarkjs');

const ZKP_DIR = path.resolve(__dirname, '..');
const ARTIFACTS_DIR = path.join(ZKP_DIR, 'artifacts');

const VERIFIER_TARGETS = [
  {
    circuit: 'ageVerification',
    contractName: 'AgeVerificationVerifier',
    outFile: 'AgeVerificationVerifier.sol',
  },
  {
    circuit: 'graduationYearVerification',
    contractName: 'GraduationYearVerifier',
    outFile: 'GraduationYearVerifier.sol',
  },
  {
    circuit: 'cgpaVerification',
    contractName: 'CgpaVerificationVerifier',
    outFile: 'CgpaVerificationVerifier.sol',
  },
  {
    circuit: 'degreeVerification',
    contractName: 'DegreeVerificationVerifier',
    outFile: 'DegreeVerificationVerifier.sol',
  },
  {
    circuit: 'credentialValidity',
    contractName: 'CredentialValidityVerifier',
    outFile: 'CredentialValidityVerifier.sol',
  },
];

async function exportVerifiers() {
  const snarkjsEntryDir = path.dirname(require.resolve('snarkjs'));
  const templatePath = path.resolve(
    snarkjsEntryDir,
    '..',
    'templates',
    'verifier_groth16.sol.ejs'
  );
  const templates = {
    groth16: fs.readFileSync(templatePath, 'utf8'),
  };

  for (const target of VERIFIER_TARGETS) {
    const zkeyPath = path.join(ARTIFACTS_DIR, `${target.circuit}_final.zkey`);
    if (!fs.existsSync(zkeyPath)) {
      throw new Error(`Missing zkey for "${target.circuit}" at ${zkeyPath}. Run setup first.`);
    }

    let solidityCode = await snarkjs.zKey.exportSolidityVerifier(zkeyPath, templates);
    solidityCode = solidityCode
      .replace(/pragma solidity\s+[^;]+;/, 'pragma solidity ^0.8.24;')
      .replace(/\bcontract Groth16Verifier\b/, `contract ${target.contractName}`);

    const outPath = path.join(ARTIFACTS_DIR, target.outFile);
    fs.writeFileSync(outPath, solidityCode, 'utf8');
    console.log(`[zkp:export-verifier] Generated ${path.relative(ZKP_DIR, outPath)}`);
  }
}

if (require.main === module) {
  exportVerifiers()
    .then(async () => {
      if (globalThis.curve_bn128) {
        await globalThis.curve_bn128.terminate();
      }
    })
    .catch(async (err) => {
      console.error(err);
      if (globalThis.curve_bn128) {
        await globalThis.curve_bn128.terminate();
      }
      process.exit(1);
    });
}

module.exports = { exportVerifiers };
