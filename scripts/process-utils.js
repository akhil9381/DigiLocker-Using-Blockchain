'use strict';

const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const RUNTIME_DIR = path.join(ROOT_DIR, '.runtime');
const PIDS_FILE = path.join(RUNTIME_DIR, 'pids.json');

function ensureRuntimeDir() {
  fs.mkdirSync(RUNTIME_DIR, { recursive: true });
}

function resolveDockerEnv() {
  const env = { ...process.env };
  const candidateBins = [];

  if (process.platform === 'win32') {
    candidateBins.push(
      'C:\\Program Files\\Docker\\Docker\\resources\\bin',
      path.join(os.homedir(), 'AppData', 'Local', 'Programs', 'DockerDesktop', 'resources', 'bin')
    );
  }

  for (const dir of candidateBins) {
    const exe = path.join(dir, 'docker.exe');
    if (fs.existsSync(exe)) {
      env.PATH = `${dir}${path.delimiter}${env.PATH || ''}`;
      env.Path = `${dir}${path.delimiter}${env.Path || ''}`;
      return { dockerBin: 'docker', env };
    }
  }

  return { dockerBin: 'docker', env };
}

function runCommandSync(command, args, { env = process.env, label } = {}) {
  const isWin = process.platform === 'win32';
  const result = isWin
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', command, ...args], {
        cwd: ROOT_DIR,
        env,
        stdio: 'inherit',
        windowsHide: true,
      })
    : spawnSync(command, args, {
        cwd: ROOT_DIR,
        env,
        stdio: 'inherit',
      });

  if (result.error) {
    throw new Error(`${label || command} failed: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(`${label || command} exited with code ${result.status}`);
  }
}

function spawnDetachedService(command, args, { logFile, env = process.env }) {
  ensureRuntimeDir();
  const logPath = path.join(RUNTIME_DIR, logFile);
  const outFd = fs.openSync(logPath, 'w');

  const isWin = process.platform === 'win32';
  const child = isWin
    ? spawn('cmd.exe', ['/d', '/c', command, ...args], {
        cwd: ROOT_DIR,
        env,
        detached: true,
        windowsHide: true,
        stdio: ['ignore', outFd, outFd],
      })
    : spawn(command, args, {
        cwd: ROOT_DIR,
        env,
        detached: true,
        stdio: ['ignore', outFd, outFd],
      });

  child.unref();
  fs.closeSync(outFd);

  return { pid: child.pid, logPath };
}

function checkTcpPort(port, host, timeoutMs = 800) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;

    const finish = (open) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(open);
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, host);
  });
}

async function isPortOpen(port, host = null, timeoutMs = 800) {
  if (host) {
    return checkTcpPort(port, host, timeoutMs);
  }
  if (await checkTcpPort(port, '127.0.0.1', timeoutMs)) {
    return true;
  }
  return checkTcpPort(port, '::1', timeoutMs);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForPort(port, { host = null, timeoutMs = 45000, label } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isPortOpen(port, host, 800)) {
      return;
    }
    await sleep(600);
  }
  throw new Error(`${label || `Port ${port}`} did not become ready within ${timeoutMs / 1000}s`);
}

async function waitForHttp(url, { method = 'GET', timeoutMs = 45000, label } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { method });
      if (res.ok) {
        return res;
      }
    } catch {
      // Retry until timeout
    }
    await sleep(750);
  }
  throw new Error(`${label || url} did not respond HTTP 200 within ${timeoutMs / 1000}s`);
}

function readPids() {
  if (!fs.existsSync(PIDS_FILE)) {
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(PIDS_FILE, 'utf8'));
  } catch {
    return null;
  }
}

function writePids(data) {
  ensureRuntimeDir();
  fs.writeFileSync(PIDS_FILE, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function removePidsFile() {
  fs.rmSync(PIDS_FILE, { force: true });
}

function killPidTree(pid) {
  if (!pid || typeof pid !== 'number') return false;

  if (process.platform === 'win32') {
    const res = spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
      stdio: 'ignore',
      windowsHide: true,
    });
    return res.status === 0;
  }

  try {
    process.kill(-pid, 'SIGTERM');
    return true;
  } catch {
    try {
      process.kill(pid, 'SIGTERM');
      return true;
    } catch {
      return false;
    }
  }
}

function stopTrackedServices() {
  const data = readPids();
  const stopped = [];
  if (data?.services) {
    for (const [name, info] of Object.entries(data.services)) {
      if (info?.pid) {
        const didKill = killPidTree(info.pid);
        stopped.push({ name, pid: info.pid, killed: didKill });
      }
    }
  }
  removePidsFile();
  return stopped;
}

module.exports = {
  ROOT_DIR,
  RUNTIME_DIR,
  PIDS_FILE,
  resolveDockerEnv,
  runCommandSync,
  spawnDetachedService,
  isPortOpen,
  waitForPort,
  waitForHttp,
  readPids,
  writePids,
  removePidsFile,
  killPidTree,
  stopTrackedServices,
};
