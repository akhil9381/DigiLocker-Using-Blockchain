#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const {
  ROOT_DIR,
  RUNTIME_DIR,
  resolveDockerEnv,
  runCommandSync,
  spawnDetachedService,
  isPortOpen,
  waitForPort,
  waitForHttp,
  writePids,
  killPidTree,
  stopTrackedServices,
} = require('./process-utils');

const REQUIRED_ZKEYS = [
  'ageVerification_final.zkey',
  'graduationYearVerification_final.zkey',
  'cgpaVerification_final.zkey',
  'degreeVerification_final.zkey',
  'credentialValidity_final.zkey',
];

function areZkpArtifactsBuilt() {
  const dir = path.join(ROOT_DIR, 'zkp', 'artifacts');
  return REQUIRED_ZKEYS.every((file) => fs.existsSync(path.join(dir, file)));
}

async function main() {
  const spawnedThisRun = [];

  try {
    console.log('[start:all] Cleaning up any previously tracked background processes...');
    stopTrackedServices();

    // 1. Infrastructure containers (MongoDB 27018 + Kubo IPFS 5001/8080)
    console.log('[start:all] Starting Docker infrastructure (MongoDB + IPFS)...');
    const { dockerBin, env: dockerEnv } = resolveDockerEnv();
    runCommandSync(dockerBin, ['compose', 'up', '-d', 'mongo', 'ipfs'], {
      env: dockerEnv,
      label: 'docker compose up -d mongo ipfs',
    });

    await waitForPort(27018, { label: 'MongoDB (27018)' });
    await waitForHttp('http://127.0.0.1:5001/api/v0/version', {
      method: 'POST',
      label: 'Kubo IPFS (5001)',
    });
    console.log('[start:all] MongoDB (27018) and Kubo IPFS (5001) are ready.');

    // 2. Ensure Circom ZKP artifacts exist before contract deploy / server start
    if (!areZkpArtifactsBuilt()) {
      console.log('[start:all] ZKP artifacts missing — running npm run zkp:build...');
      runCommandSync('npm', ['run', 'zkp:build'], { label: 'npm run zkp:build' });
    }

    const trackedServices = {};

    // 3. Hardhat Ethereum Node (8545)
    if (await isPortOpen(8545)) {
      console.log('[start:all] Port 8545 already active — reusing existing Hardhat RPC node.');
    } else {
      console.log('[start:all] Starting local Hardhat node on port 8545...');
      const hh = spawnDetachedService('npm', ['--workspace=blockchain', 'run', 'node'], {
        logFile: 'hardhat.log',
      });
      spawnedThisRun.push(hh.pid);
      trackedServices.hardhat = hh;
      await waitForPort(8545, { label: 'Hardhat RPC (8545)', timeoutMs: 45000 });
    }

    // 4. Deploy contracts, sync ABIs/addresses, seed Issuer (#1), and seed Admin
    console.log('[start:all] Deploying contracts and syncing artifacts...');
    runCommandSync('npm', ['run', 'chain:deploy:local'], { label: 'chain:deploy:local' });

    console.log('[start:all] Seeding authorized institution issuer (Account #1)...');
    runCommandSync('npm', ['run', 'chain:seed:local'], { label: 'chain:seed:local' });

    console.log('[start:all] Ensuring platform administrator (ADMIN) account exists...');
    runCommandSync('npm', ['run', 'seed:admin'], { label: 'seed:admin' });

    // 5. Backend Express API (5000)
    if (await isPortOpen(5000)) {
      console.log('[start:all] Port 5000 already active — reusing existing backend server.');
    } else {
      console.log('[start:all] Starting Backend API server on port 5000...');
      const backend = spawnDetachedService('npm', ['--workspace=backend', 'run', 'dev'], {
        logFile: 'backend.log',
      });
      spawnedThisRun.push(backend.pid);
      trackedServices.backend = backend;
      await waitForHttp('http://127.0.0.1:5000/api/v1/health', {
        label: 'Backend API (5000)',
        timeoutMs: 45000,
      });
    }

    // 6. Frontend Vite Dev Server (5173)
    if (await isPortOpen(5173)) {
      console.log('[start:all] Port 5173 already active — reusing existing frontend server.');
    } else {
      console.log('[start:all] Starting Frontend Vite dev server on port 5173...');
      const frontend = spawnDetachedService('npm', ['--workspace=frontend', 'run', 'dev'], {
        logFile: 'frontend.log',
      });
      spawnedThisRun.push(frontend.pid);
      trackedServices.frontend = frontend;
      await waitForHttp('http://localhost:5173', {
        label: 'Frontend Dev Server (5173)',
        timeoutMs: 45000,
      });
    }

    writePids({
      startedAt: new Date().toISOString(),
      services: trackedServices,
    });

    console.log('\n=== DigiLocker ZKP Stack Started Successfully ===');
    console.log('  Frontend Web App : http://localhost:5173');
    console.log('  Backend REST API : http://localhost:5000/api/v1/health');
    console.log('  Hardhat RPC Node : http://127.0.0.1:8545 (Chain ID 31337)');
    console.log('  Kubo IPFS API    : http://127.0.0.1:5001');
    console.log('  MongoDB          : 127.0.0.1:27018');
    console.log(`  Service Logs     : ${RUNTIME_DIR}`);
    console.log('  Stop Everything  : npm run stop:all\n');
  } catch (err) {
    console.error(`\n[start:all] Startup failed: ${err.message}`);
    for (const pid of spawnedThisRun) {
      killPidTree(pid);
    }
    process.exit(1);
  }
}

main();
