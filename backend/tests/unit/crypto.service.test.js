'use strict';

process.env.NODE_ENV = 'test';

const crypto = require('crypto');
const cryptoService = require('../../src/services/crypto.service');

function flipFirstHexByte(hex) {
  const buf = Buffer.from(hex, 'hex');
  buf[0] ^= 0xff;
  return buf.toString('hex');
}

describe('cryptoService (AES-256-GCM envelope encryption)', () => {
  it('encrypts and decrypts text and binary buffers with matching AAD', () => {
    const textPlaintext = Buffer.from('Sensitive citizen identity document payload', 'utf8');
    const binaryPlaintext = crypto.randomBytes(4096);
    const aad = 'user-12345';

    const encText = cryptoService.encryptBuffer(textPlaintext, aad);
    expect(Buffer.isBuffer(encText.ciphertext)).toBe(true);
    expect(encText.ciphertext.equals(textPlaintext)).toBe(false);
    expect(encText.encryption.algorithm).toBe('aes-256-gcm');

    const decText = cryptoService.decryptBuffer(encText.ciphertext, encText.encryption, aad);
    expect(decText.equals(textPlaintext)).toBe(true);

    const encBin = cryptoService.encryptBuffer(binaryPlaintext, aad);
    const decBin = cryptoService.decryptBuffer(encBin.ciphertext, encBin.encryption, aad);
    expect(decBin.equals(binaryPlaintext)).toBe(true);
  });

  it('generates a fresh random DEK and IV on every encryption', () => {
    const payload = Buffer.from('Identical plaintext buffer');
    const a = cryptoService.encryptBuffer(payload, 'owner-1');
    const b = cryptoService.encryptBuffer(payload, 'owner-1');

    expect(a.ciphertext.equals(b.ciphertext)).toBe(false);
    expect(a.encryption.iv).not.toBe(b.encryption.iv);
    expect(a.encryption.wrappedDek).not.toBe(b.encryption.wrappedDek);
    expect(a.encryption.keyIv).not.toBe(b.encryption.keyIv);
  });

  it('rejects tampered ciphertext, authTag, wrappedDek, keyAuthTag, or mismatched AAD', () => {
    const payload = Buffer.from('Tamper test payload');
    const { ciphertext, encryption } = cryptoService.encryptBuffer(payload, 'owner-A');

    // 1. Tampered ciphertext
    const badCipher = Buffer.from(ciphertext);
    badCipher[0] ^= 0x01;
    expect(() => cryptoService.decryptBuffer(badCipher, encryption, 'owner-A')).toThrow();

    // 2. Tampered file authTag
    expect(() =>
      cryptoService.decryptBuffer(
        ciphertext,
        { ...encryption, authTag: flipFirstHexByte(encryption.authTag) },
        'owner-A'
      )
    ).toThrow();

    // 3. Tampered wrappedDek
    expect(() =>
      cryptoService.decryptBuffer(
        ciphertext,
        { ...encryption, wrappedDek: flipFirstHexByte(encryption.wrappedDek) },
        'owner-A'
      )
    ).toThrow();

    // 4. Tampered keyAuthTag
    expect(() =>
      cryptoService.decryptBuffer(
        ciphertext,
        { ...encryption, keyAuthTag: flipFirstHexByte(encryption.keyAuthTag) },
        'owner-A'
      )
    ).toThrow();

    // 5. Wrong AAD (e.g., wrong ownerId)
    expect(() => cryptoService.decryptBuffer(ciphertext, encryption, 'owner-B')).toThrow();
  });
});
