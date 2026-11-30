'use strict';

const { expect } = require('chai');
const {
  buildGraduationYearInput,
  buildCgpaInput,
  buildDegreeInput,
} = require('../inputs/builders/academicInputBuilders');
const { generateProof } = require('../prover/generateProof');
const { verifyProof } = require('../verifier/verifyProof');

describe('Academic Poseidon(5) Groth16 circuits', function () {
  this.timeout(45000);

  after(async () => {
    if (globalThis.curve_bn128) {
      await globalThis.curve_bn128.terminate();
    }
  });

  const sharedAttributes = {
    degree: 'B.Tech Computer Science',
    graduationYear: 2025,
    cgpa: 8.65,
    rollNumber: 'CS21B042',
  };
  const sharedSalt = '77665544332211009988';

  it('proves graduationYear >= minGraduationYear without disclosing graduationYear or cgpa', async () => {
    const input = buildGraduationYearInput({
      attributes: sharedAttributes,
      salt: sharedSalt,
      minGraduationYear: 2022,
      verifierNonce: '9001001',
    });

    const { proof, publicSignals } = await generateProof('graduationYearVerification', input);
    expect(publicSignals).to.have.lengthOf(4);
    expect(publicSignals[0]).to.equal('2022');
    expect(publicSignals[2]).to.equal(input.credentialCommitment);
    expect(publicSignals[3]).to.equal('9001001');
    expect(publicSignals).to.not.include('2025');
    expect(publicSignals).to.not.include('865');

    expect(await verifyProof('graduationYearVerification', proof, publicSignals)).to.equal(true);

    // Replay with different verifierNonce fails
    const replayed = [...publicSignals];
    replayed[3] = '9001002';
    expect(await verifyProof('graduationYearVerification', proof, replayed)).to.equal(false);

    // Witness below threshold must fail
    const failingInput = buildGraduationYearInput({
      attributes: sharedAttributes,
      salt: sharedSalt,
      minGraduationYear: 2026,
      verifierNonce: '9001003',
    });
    let witnessFailed = false;
    try {
      await generateProof('graduationYearVerification', failingInput);
    } catch {
      witnessFailed = true;
    }
    expect(witnessFailed).to.equal(true);
  });

  it('proves CGPA >= threshold (8.00 -> 800) using the exact same credentialCommitment without disclosing 8.65', async () => {
    const input = buildCgpaInput({
      attributes: sharedAttributes,
      salt: sharedSalt,
      minCgpa: 8.0,
      verifierNonce: '8001001',
    });

    const { proof, publicSignals } = await generateProof('cgpaVerification', input);
    expect(publicSignals).to.have.lengthOf(4);
    expect(publicSignals[0]).to.equal('800');
    expect(publicSignals[2]).to.equal(input.credentialCommitment);
    expect(publicSignals[3]).to.equal('8001001');
    expect(publicSignals).to.not.include('865');
    expect(publicSignals).to.not.include('2025');

    expect(await verifyProof('cgpaVerification', proof, publicSignals)).to.equal(true);

    // Tampered higher CGPA threshold fails
    const tampered = [...publicSignals];
    tampered[0] = '950';
    expect(await verifyProof('cgpaVerification', proof, tampered)).to.equal(false);

    // Failing threshold rejects witness
    const failingInput = buildCgpaInput({
      attributes: sharedAttributes,
      salt: sharedSalt,
      minCgpa: 9.2,
      verifierNonce: '8001002',
    });
    let witnessFailed = false;
    try {
      await generateProof('cgpaVerification', failingInput);
    } catch {
      witnessFailed = true;
    }
    expect(witnessFailed).to.equal(true);
  });

  it('proves valid degree possession matching the same commitment without leaking any private attribute', async () => {
    const input = buildDegreeInput({
      attributes: sharedAttributes,
      salt: sharedSalt,
      verifierNonce: '7001001',
    });

    const { proof, publicSignals } = await generateProof('degreeVerification', input);
    expect(publicSignals).to.have.lengthOf(3);
    expect(publicSignals[0]).to.equal(input.schemaField);
    expect(publicSignals[1]).to.equal(input.credentialCommitment);
    expect(publicSignals[2]).to.equal('7001001');
    expect(publicSignals).to.not.include('2025');
    expect(publicSignals).to.not.include('865');

    expect(await verifyProof('degreeVerification', proof, publicSignals)).to.equal(true);

    // Fabricated attribute hash or wrong salt cannot satisfy commitment preimage
    let badWitness = false;
    try {
      await generateProof('degreeVerification', {
        ...input,
        salt: '111111111',
      });
    } catch {
      badWitness = true;
    }
    expect(badWitness).to.equal(true);
  });
});
