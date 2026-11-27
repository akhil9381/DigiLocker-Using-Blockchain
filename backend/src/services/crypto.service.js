'use strict';

const crypto = require('crypto');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const DEK_BYTES = 32;
const MASTER_KEK = Buffer.from(env.MASTER_ENCRYPTION_KEY, 'hex');

/**
 * Encrypts plaintext using a fresh random 256-bit DEK (AES-256-GCM) and wraps the DEK with MASTER_KEK.
 * @param {Buffer} plaintextBuffer
 * @param {string} [aad]
 */
function encryptBuffer(plaintextBuffer, aad = '') {
  if (!Buffer.isBuffer(plaintextBuffer)) {
    throw new TypeError('plaintextBuffer must be a Buffer');
  }

  const dek = crypto.randomBytes(DEK_BYTES);
  const fileIv = crypto.randomBytes(IV_BYTES);
  const keyIv = crypto.randomBytes(IV_BYTES);

  try {
    const fileCipher = crypto.createCipheriv(ALGORITHM, dek, fileIv);
    if (aad) {
      fileCipher.setAAD(Buffer.from(String(aad), 'utf8'));
    }
    const ciphertext = Buffer.concat([fileCipher.update(plaintextBuffer), fileCipher.final()]);
    const authTag = fileCipher.getAuthTag().toString('hex');

    const keyCipher = crypto.createCipheriv(ALGORITHM, MASTER_KEK, keyIv);
    const wrappedDek = Buffer.concat([keyCipher.update(dek), keyCipher.final()]).toString('hex');
    const keyAuthTag = keyCipher.getAuthTag().toString('hex');

    return {
      ciphertext,
      encryption: {
        algorithm: ALGORITHM,
        iv: fileIv.toString('hex'),
        authTag,
        wrappedDek,
        keyIv: keyIv.toString('hex'),
        keyAuthTag,
      },
    };
  } finally {
    dek.fill(0);
  }
}

/**
 * Unwraps the document DEK using MASTER_KEK and decrypts/authenticates the ciphertext buffer.
 * @param {Buffer} ciphertextBuffer
 * @param {{ iv: string, authTag: string, wrappedDek: string, keyIv: string, keyAuthTag: string }} encryption
 * @param {string} [aad]
 * @returns {Buffer}
 */
function decryptBuffer(ciphertextBuffer, encryption, aad = '') {
  if (!Buffer.isBuffer(ciphertextBuffer)) {
    throw new TypeError('ciphertextBuffer must be a Buffer');
  }
  if (
    !encryption ||
    !encryption.iv ||
    !encryption.authTag ||
    !encryption.wrappedDek ||
    !encryption.keyIv ||
    !encryption.keyAuthTag
  ) {
    throw new ApiError(500, 'Document encryption metadata is incomplete', 'DECRYPTION_FAILED');
  }

  let dek;
  try {
    const keyDecipher = crypto.createDecipheriv(
      ALGORITHM,
      MASTER_KEK,
      Buffer.from(encryption.keyIv, 'hex')
    );
    keyDecipher.setAuthTag(Buffer.from(encryption.keyAuthTag, 'hex'));
    dek = Buffer.concat([
      keyDecipher.update(Buffer.from(encryption.wrappedDek, 'hex')),
      keyDecipher.final(),
    ]);
  } catch {
    throw new ApiError(500, 'Failed to decrypt document key', 'DECRYPTION_FAILED');
  }

  try {
    const fileDecipher = crypto.createDecipheriv(
      ALGORITHM,
      dek,
      Buffer.from(encryption.iv, 'hex')
    );
    if (aad) {
      fileDecipher.setAAD(Buffer.from(String(aad), 'utf8'));
    }
    fileDecipher.setAuthTag(Buffer.from(encryption.authTag, 'hex'));
    return Buffer.concat([fileDecipher.update(ciphertextBuffer), fileDecipher.final()]);
  } catch {
    throw new ApiError(500, 'Document decryption or authentication failed', 'DECRYPTION_FAILED');
  } finally {
    dek.fill(0);
  }
}

module.exports = {
  encryptBuffer,
  decryptBuffer,
};
