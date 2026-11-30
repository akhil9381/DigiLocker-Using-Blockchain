'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const snarkjs = require('snarkjs');
const { exportVerifiers } = require('./export-verifier');

const ZKP_DIR = path.resolve(__dirname, '..');
const ARTIFACTS_DIR = path.join(ZKP_DIR, 'artifacts');
const PTAU_DIR = path.join(ARTIFACTS_DIR, 'ptau');

const PTAU_POWER = 12; // Supports up to 2^12 = 4096 constraints (our circuits use ~400-500)
const CIRCUITS = [
  'ageVerification',
  'graduationYearVerification',
  'cgpaVerification',
  'degreeVerification',
  'credentialValidity',
];

function randomEntropy() {
  return crypto.randomBytes(32).toString('hex');
}

async function ensurePhase2Ptau() {
  fs.mkdirSync(PTAU_DIR, { recursive: true });
  const finalPtau = path.join(PTAU_DIR, `pot${PTAU_POWER}_final.ptau`);

  if (fs.existsSync(finalPtau)) {
    console.log(`[zkp:setup] Reusing existing Powers of Tau: ${path.relative(ZKP_DIR, finalPtau)}`);
    return finalPtau;
  }

  const ptau00 = path.join(PTAU_DIR, `pot${PTAU_POWER}_0000.ptau`);
  const ptau01 = path.join(PTAU_DIR, `pot${PTAU_POWER}_0001.ptau`);

  console.log(`[zkp:setup] Generating local BN128 Powers of Tau (2^${PTAU_POWER})...`);
  const curve = await snarkjs.curves.getCurveFromName('bn128');
  await snarkjs.powersOfTau.newAccumulator(curve, PTAU_POWER, ptau00);
  await snarkjs.powersOfTau.contribute(
    ptau00,
    ptau01,
    'DigiLocker Local Ceremony',
    randomEntropy()
  );
  await snarkjs.powersOfTau.preparePhase2(ptau01, finalPtau);

  fs.rmSync(ptau00, { force: true });
  fs.rmSync(ptau01, { force: true });

  console.log(`[zkp:setup] Phase 2 ptau ready: ${path.relative(ZKP_DIR, finalPtau)}`);
  return finalPtau;
}

async function setupCircuit(circuitName, ptauPath) {
  const r1csPath = path.join(ARTIFACTS_DIR, `${circuitName}.r1cs`);
  if (!fs.existsSync(r1csPath)) {
    throw new Error(`Missing R1CS file at ${r1csPath}. Run compile first.`);
  }

  const zkey00 = path.join(ARTIFACTS_DIR, `${circuitName}_0000.zkey`);
  const finalZkey = path.join(ARTIFACTS_DIR, `${circuitName}_final.zkey`);
  const vkeyPath = path.join(ARTIFACTS_DIR, `${circuitName}_verification_key.json`);

  console.log(`[zkp:setup] Running Groth16 setup for ${circuitName}...`);
  await snarkjs.zKey.newZKey(r1csPath, ptauPath, zkey00);
  await snarkjs.zKey.contribute(
    zkey00,
    finalZkey,
    `DigiLocker ${circuitName} contribution`,
    randomEntropy()
  );
  fs.rmSync(zkey00, { force: true });

  const vkey = await snarkjs.zKey.exportVerificationKey(finalZkey);
  fs.writeFileSync(vkeyPath, `${JSON.stringify(vkey, null, 2)}\n`, 'utf8');

  console.log(
    `[zkp:setup] Generated ${path.relative(ZKP_DIR, finalZkey)} and ${path.relative(ZKP_DIR, vkeyPath)}`
  );
}

async function main() {
  const ptauPath = await ensurePhase2Ptau();
  for (const circuit of CIRCUITS) {
    await setupCircuit(circuit, ptauPath);
  }
  await exportVerifiers();
  console.log('[zkp:setup] Groth16 setup complete.');
}

main()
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
