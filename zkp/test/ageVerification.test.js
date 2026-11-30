'use strict';

const { expect } = require('chai');
const { buildAgeVerificationInput } = require('../inputs/builders/ageInputBuilder');
const { generateProof } = require('../prover/generateProof');
const { verifyProof } = require('../verifier/verifyProof');

describe('ageVerification Groth16 circuit', function () {
  this.timeout(30000);

  after(async () => {
    if (globalThis.curve_bn128) {
      await globalThis.curve_bn128.terminate();
    }
  });

  it('generates and verifies a valid proof for an adult without revealing birthYear', async () => {
    const input = buildAgeVerificationInput({
      birthYear: 2001,
      salt: '9876543210123456789',
      currentYear: 2026,
      minAge: 18,
    });

    const { proof, publicSignals } = await generateProof('ageVerification', input);
    expect(publicSignals).to.have.lengthOf(4);
    expect(publicSignals[0]).to.equal('2026');
    expect(publicSignals[1]).to.equal('18');
    expect(publicSignals[3]).to.equal(input.credentialCommitment);
    // Private birthYear must never appear in publicSignals
    expect(publicSignals).to.not.include('2001');

    const isValid = await verifyProof('ageVerification', proof, publicSignals);
    expect(isValid).to.equal(true);
  });

  it('accepts exact threshold boundary (age === minAge)', async () => {
    const input = buildAgeVerificationInput({
      birthYear: 2008,
      salt: '1122334455667788',
      currentYear: 2026,
      minAge: 18,
    });

    const { proof, publicSignals } = await generateProof('ageVerification', input);
    expect(await verifyProof('ageVerification', proof, publicSignals)).to.equal(true);
  });

  it('rejects underage witness generation', async () => {
    const input = buildAgeVerificationInput({
      birthYear: 2015,
      salt: '5566778899',
      currentYear: 2026,
      minAge: 18,
    });

    let failed = false;
    try {
      await generateProof('ageVerification', input);
    } catch {
      failed = true;
    }
    expect(failed).to.equal(true);
  });

  it('rejects wrong credential commitment and tampered public signals', async () => {
    const validInput = buildAgeVerificationInput({
      birthYear: 1998,
      salt: '4455667788',
      currentYear: 2026,
      minAge: 21,
    });

    const wrongCommitInput = {
      ...validInput,
      credentialCommitment: '12345678901234567890',
    };

    let commitFailed = false;
    try {
      await generateProof('ageVerification', wrongCommitInput);
    } catch {
      commitFailed = true;
    }
    expect(commitFailed).to.equal(true);

    const { proof, publicSignals } = await generateProof('ageVerification', validInput);
    const tamperedSignals = [...publicSignals];
    tamperedSignals[1] = '30'; // Claim minAge=30 using proof generated for minAge=21

    const verified = await verifyProof('ageVerification', proof, tamperedSignals);
    expect(verified).to.equal(false);
  });
});
