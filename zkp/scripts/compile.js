'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ZKP_DIR = path.resolve(__dirname, '..');
const ROOT_DIR = path.resolve(ZKP_DIR, '..');
const ARTIFACTS_DIR = path.join(ZKP_DIR, 'artifacts');
const CIRCUITS_DIR = path.join(ZKP_DIR, 'circuits');
const NODE_MODULES_DIR = path.join(ROOT_DIR, 'node_modules');

const CIRCUITS = [
  'ageVerification.circom',
  'graduationYearVerification.circom',
  'cgpaVerification.circom',
  'degreeVerification.circom',
  'credentialValidity.circom',
];

function resolveCircomBinary() {
  const candidates = ['circom'];
  if (process.platform === 'win32') {
    candidates.push(
      path.join(os.homedir(), '.cargo', 'bin', 'circom.exe'),
      'C:\\tools\\circom\\circom.exe'
    );
  }

  for (const bin of candidates) {
    const check = spawnSync(bin, ['--version'], { encoding: 'utf8' });
    if (check.status === 0) {
      return bin;
    }
  }

  throw new Error(
    'Circom compiler executable was not found on PATH or in ~/.cargo/bin/circom.exe.'
  );
}

function main() {
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  const circomBin = resolveCircomBinary();
  console.log(`[zkp:compile] Using compiler: ${circomBin}`);

  for (const filename of CIRCUITS) {
    const circuitPath = path.join(CIRCUITS_DIR, filename);
    console.log(`[zkp:compile] Compiling ${filename}...`);

    const result = spawnSync(
      circomBin,
      [circuitPath, '-l', NODE_MODULES_DIR, '--r1cs', '--wasm', '--sym', '-o', ARTIFACTS_DIR],
      { stdio: 'inherit' }
    );

    if (result.status !== 0) {
      throw new Error(`Circom compilation failed for ${filename} (exit code ${result.status})`);
    }
  }

  console.log('[zkp:compile] All circuits compiled successfully.');
}

main();
