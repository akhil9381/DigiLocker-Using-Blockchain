'use strict';

const ipfsConfig = require('../config/ipfs');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');

async function ipfsRequest(endpoint, options = {}) {
  const url = `${ipfsConfig.apiUrl}${endpoint}`;
  try {
    const response = await fetch(url, {
      method: 'POST',
      signal: AbortSignal.timeout(ipfsConfig.timeoutMs),
      ...options,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      logger.error({ status: response.status, endpoint, errorText }, 'IPFS API returned error');
      throw new ApiError(
        502,
        `IPFS storage request failed with status ${response.status}`,
        'IPFS_ERROR'
      );
    }

    return response;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    logger.error({ err, endpoint }, 'Failed to reach IPFS HTTP API');
    throw new ApiError(502, 'IPFS storage service unavailable', 'IPFS_UNAVAILABLE');
  }
}

async function checkIpfsHealth() {
  const response = await ipfsRequest('/api/v0/version');
  return response.json();
}

/**
 * Pins an encrypted buffer to IPFS using an anonymized filename.
 * @param {Buffer} encryptedBuffer
 * @returns {Promise<{ cid: string, size: number }>}
 */
async function uploadBuffer(encryptedBuffer) {
  const form = new FormData();
  const blob = new Blob([encryptedBuffer], { type: 'application/octet-stream' });
  form.append('file', blob, 'encrypted.bin');

  const response = await ipfsRequest('/api/v0/add?pin=true&cid-version=1', {
    body: form,
  });

  const payload = await response.json();
  if (!payload || !payload.Hash) {
    throw new ApiError(502, 'IPFS upload response did not contain a CID', 'IPFS_ERROR');
  }

  return {
    cid: payload.Hash,
    size: Number(payload.Size) || encryptedBuffer.length,
  };
}

/**
 * Retrieves raw encrypted bytes for a CID from IPFS.
 * @param {string} cid
 * @returns {Promise<Buffer>}
 */
async function downloadBuffer(cid) {
  const response = await ipfsRequest(`/api/v0/cat?arg=${encodeURIComponent(cid)}`);
  const arrayBuf = await response.arrayBuffer();
  return Buffer.from(arrayBuf);
}

/**
 * Best-effort unpin when archiving a document or rolling back a failed upload.
 * @param {string} cid
 */
async function unpinCid(cid) {
  try {
    await ipfsRequest(`/api/v0/pin/rm?arg=${encodeURIComponent(cid)}`);
    return true;
  } catch (err) {
    logger.warn({ err, cid }, 'Best-effort IPFS unpin failed');
    return false;
  }
}

module.exports = {
  checkIpfsHealth,
  uploadBuffer,
  downloadBuffer,
  unpinCid,
};
