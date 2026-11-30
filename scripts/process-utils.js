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

function getWindowsCmdPath() {
  const sysRoot = process.env.SystemRoot || process.env.windir || 'C:\\Windows';
  const candidates = [
    process.env.ComSpec,
    process.env.COMSPEC,
    path.join(sysRoot, 'System32', 'cmd.exe'),
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return 'cmd.exe';
}

function getWindowsTaskkillPath() {
  const sysRoot = process.env.SystemRoot || process.env.windir || 'C:\\Windows';
  const candidate = path.join(sysRoot, 'System32', 'taskkill.exe');
  return fs.existsSync(candidate) ? candidate : 'taskkill';
}

function prependToEnvPath(env, dir = null) {
  const isWin = process.platform === 'win32';
  const pathKeys = Object.keys(env).filter((k) => k.toLowerCase() === 'path');
  const primaryKey = pathKeys[0] || (isWin ? 'Path' : 'PATH');
  const existingParts = pathKeys
    .map((k) => env[k])
    .filter(Boolean)
    .join(path.delimiter)
    .split(path.delimiter)
    .filter(Boolean);

  for (const k of pathKeys) {
    if (k !== primaryKey) {
      delete env[k];
    }
  }

  const combined = dir ? [dir, ...existingParts] : existingParts;
  const seen = new Set();
  const deduped = [];
  for (const entry of combined) {
    const key = isWin ? entry.toLowerCase() : entry;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(entry);
    }
  }

  env[primaryKey] = deduped.join(path.delimiter);
  return env;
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
      prependToEnvPath(env, dir);
      return { dockerBin: exe, env };
    }
  }

  prependToEnvPath(env);
  return { dockerBin: 'docker', env };
}

function runCommandSync(command, args, { env = process.env, label } = {}) {
  const isWin = process.platform === 'win32';
  let result;

  if (!isWin) {
    result = spawnSync(command, args, {
      cwd: ROOT_DIR,
      env,
      stdio: 'inherit',
    });
  } else if (command.toLowerCase().endsWith('.exe') && fs.existsSync(command)) {
    result = spawnSync(command, args, {
      cwd: ROOT_DIR,
      env,
      stdio: 'inherit',
      windowsHide: true,
    });
  } else {
    result = spawnSync(getWindowsCmdPath(), ['/d', '/s', '/c', command, ...args], {
      cwd: ROOT_DIR,
      env,
      stdio: 'inherit',
      windowsHide: true,
    });
  }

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
    ? spawn(getWindowsCmdPath(), ['/d', '/c', command, ...args], {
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
    const res = spawnSync(getWindowsTaskkillPath(), ['/PID', String(pid), '/T', '/F'], {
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
