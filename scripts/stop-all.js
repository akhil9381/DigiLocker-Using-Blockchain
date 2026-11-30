#!/usr/bin/env node
'use strict';

const {
  resolveDockerEnv,
  runCommandSync,
  stopTrackedServices,
} = require('./process-utils');

function main() {
  const args = process.argv.slice(2);
  const resetVolumes = args.includes('--reset') || args.includes('--volumes');

  console.log('[stop:all] Stopping tracked DigiLocker ZKP services...');
  const stopped = stopTrackedServices();

  if (stopped.length === 0) {
    console.log('[stop:all] No tracked background PIDs found in .runtime/pids.json.');
  } else {
    for (const entry of stopped) {
      console.log(
        `[stop:all] ${entry.name} (PID ${entry.pid}): ${entry.killed ? 'stopped' : 'already exited'}`
      );
    }
  }

  console.log(
    resetVolumes
      ? '[stop:all] Stopping Docker containers and wiping volumes (docker compose down -v)...'
      : '[stop:all] Stopping Docker containers (docker compose down)...'
  );

  const { dockerBin, env: dockerEnv } = resolveDockerEnv();
  const composeArgs = resetVolumes ? ['compose', 'down', '-v'] : ['compose', 'down'];
  runCommandSync(dockerBin, composeArgs, {
    env: dockerEnv,
    label: `docker ${composeArgs.join(' ')}`,
  });

  console.log('[stop:all] All DigiLocker ZKP services and containers stopped.');
}

try {
  main();
} catch (err) {
  console.error(`[stop:all] Failed: ${err.message}`);
  process.exit(1);
}
