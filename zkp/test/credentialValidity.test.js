'use strict';

const { expect } = require('chai');
const { buildCredentialValidityInput } = require('../inputs/builders/validityInputBuilder');
const { generateProof } = require('../prover/generateProof');
const { verifyProof } = require('../verifier/verifyProof');

describe('credentialValidity Groth16 circuit', function () {
  this.timeout(30000);

  after(async () => {
    if (globalThis.curve_bn128) {
      await globalThis.curve_bn128.terminate();
    }
  });

  it('proves knowledge of credential preimage bound to verifierNonce', async () => {
    const input = buildCredentialValidityInput({
      attributes: { degree: 'B.Tech CS', graduationYear: 2026, gpa: '9.1' },
      salt: '998877665544332211',
      credentialType: 'DEGREE_CERTIFICATE',
      verifierNonce: '424242424242',
    });

    const { proof, publicSignals } = await generateProof('credentialValidity', input);
    expect(publicSignals).to.have.lengthOf(3);
    expect(publicSignals[0]).to.equal(input.schemaField);
    expect(publicSignals[1]).to.equal(input.credentialCommitment);
    expect(publicSignals[2]).to.equal('424242424242');

    const verified = await verifyProof('credentialValidity', proof, publicSignals);
    expect(verified).to.equal(true);
  });

  it('rejects replayed proof with modified verifierNonce and rejects mismatched salt', async () => {
    const input = buildCredentialValidityInput({
      attributes: { employer: 'Acme', roleTitle: 'Engineer', startYear: 2025 },
      salt: '777888999',
      credentialType: 'EMPLOYMENT_PROOF',
      verifierNonce: '100001',
    });

    const { proof, publicSignals } = await generateProof('credentialValidity', input);

    const replayedSignals = [...publicSignals];
    replayedSignals[2] = '100002'; // Different verifier nonce
    expect(await verifyProof('credentialValidity', proof, replayedSignals)).to.equal(false);

    let badSaltFailed = false;
    try {
      await generateProof('credentialValidity', {
        ...input,
        salt: '111111111',
      });
    } catch {
      badSaltFailed = true;
    }
    expect(badSaltFailed).to.equal(true);
  });
});
