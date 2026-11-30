'use strict';

const fs = require('fs');
const path = require('path');
const { expect } = require('chai');
const { ethers } = require('hardhat');

const { buildAgeVerificationInput } = require('../../zkp/inputs/builders/ageInputBuilder');
const {
  buildGraduationYearInput,
  buildCgpaInput,
  buildDegreeInput,
} = require('../../zkp/inputs/builders/academicInputBuilders');
const {
  buildCredentialValidityInput,
} = require('../../zkp/inputs/builders/validityInputBuilder');
const { generateProof, generateSolidityCalldata } = require('../../zkp/prover/generateProof');

describe('On-Chain Groth16 Verifiers', function () {
  this.timeout(45000);

  const hasVerifier = (contractFile) =>
    fs.existsSync(path.resolve(__dirname, '../contracts/verifiers', contractFile));

  after(async () => {
    if (globalThis.curve_bn128) {
      await globalThis.curve_bn128.terminate();
    }
  });

  it('verifies valid ageVerification Groth16 proof on-chain and rejects tampered signals', async function () {
    if (!hasVerifier('AgeVerificationVerifier.sol')) this.skip();

    const AgeVerifier = await ethers.getContractFactory('AgeVerificationVerifier');
    const verifier = await AgeVerifier.deploy();
    await verifier.waitForDeployment();

    const input = buildAgeVerificationInput({
      birthYear: 1999,
      salt: '31415926535',
      currentYear: 2026,
      minAge: 18,
    });
    const { proof, publicSignals } = await generateProof('ageVerification', input);
    const calldata = await generateSolidityCalldata(proof, publicSignals);

    expect(await verifier.verifyProof(calldata.a, calldata.b, calldata.c, calldata.input)).to.equal(
      true
    );

    const tamperedInput = [...calldata.input];
    tamperedInput[1] = '25';
    expect(await verifier.verifyProof(calldata.a, calldata.b, calldata.c, tamperedInput)).to.equal(
      false
    );
  });

  it('verifies graduationYearVerification, cgpaVerification, and degreeVerification on-chain', async function () {
    if (
      !hasVerifier('GraduationYearVerifier.sol') ||
      !hasVerifier('CgpaVerificationVerifier.sol') ||
      !hasVerifier('DegreeVerificationVerifier.sol')
    ) {
      this.skip();
    }

    const attributes = { degree: 'B.Tech AI', graduationYear: 2025, cgpa: 8.85 };
    const salt = '5544332211009988';

    // 1. Graduation Year >= 2023
    const GradVerifier = await ethers.getContractFactory('GraduationYearVerifier');
    const gradVerifier = await GradVerifier.deploy();
    await gradVerifier.waitForDeployment();

    const gradInput = buildGraduationYearInput({
      attributes,
      salt,
      minGraduationYear: 2023,
      verifierNonce: '12301',
    });
    const gradProof = await generateProof('graduationYearVerification', gradInput);
    const gradCalldata = await generateSolidityCalldata(gradProof.proof, gradProof.publicSignals);
    expect(
      await gradVerifier.verifyProof(
        gradCalldata.a,
        gradCalldata.b,
        gradCalldata.c,
        gradCalldata.input
      )
    ).to.equal(true);

    // 2. CGPA >= 8.00 (800)
    const CgpaVerifier = await ethers.getContractFactory('CgpaVerificationVerifier');
    const cgpaVerifier = await CgpaVerifier.deploy();
    await cgpaVerifier.waitForDeployment();

    const cgpaInput = buildCgpaInput({
      attributes,
      salt,
      minCgpa: 8.0,
      verifierNonce: '12302',
    });
    const cgpaProof = await generateProof('cgpaVerification', cgpaInput);
    const cgpaCalldata = await generateSolidityCalldata(cgpaProof.proof, cgpaProof.publicSignals);
    expect(
      await cgpaVerifier.verifyProof(
        cgpaCalldata.a,
        cgpaCalldata.b,
        cgpaCalldata.c,
        cgpaCalldata.input
      )
    ).to.equal(true);

    const tamperedCgpa = [...cgpaCalldata.input];
    tamperedCgpa[0] = '950';
    expect(
      await cgpaVerifier.verifyProof(cgpaCalldata.a, cgpaCalldata.b, cgpaCalldata.c, tamperedCgpa)
    ).to.equal(false);

    // 3. Degree Possession
    const DegreeVerifier = await ethers.getContractFactory('DegreeVerificationVerifier');
    const degreeVerifier = await DegreeVerifier.deploy();
    await degreeVerifier.waitForDeployment();

    const degreeInput = buildDegreeInput({
      attributes,
      salt,
      verifierNonce: '12303',
    });
    const degreeProof = await generateProof('degreeVerification', degreeInput);
    const degreeCalldata = await generateSolidityCalldata(
      degreeProof.proof,
      degreeProof.publicSignals
    );
    expect(
      await degreeVerifier.verifyProof(
        degreeCalldata.a,
        degreeCalldata.b,
        degreeCalldata.c,
        degreeCalldata.input
      )
    ).to.equal(true);
  });

  it('verifies valid credentialValidity Groth16 proof on-chain and rejects tampered nonce', async function () {
    if (!hasVerifier('CredentialValidityVerifier.sol')) this.skip();

    const ValidityVerifier = await ethers.getContractFactory('CredentialValidityVerifier');
    const verifier = await ValidityVerifier.deploy();
    await verifier.waitForDeployment();

    const input = buildCredentialValidityInput({
      attributes: { degree: 'B.Tech', year: 2026 },
      salt: '2718281828',
      credentialType: 'DEGREE_CERTIFICATE',
      verifierNonce: '777777',
    });
    const { proof, publicSignals } = await generateProof('credentialValidity', input);
    const calldata = await generateSolidityCalldata(proof, publicSignals);

    expect(await verifier.verifyProof(calldata.a, calldata.b, calldata.c, calldata.input)).to.equal(
      true
    );

    const tamperedInput = [...calldata.input];
    tamperedInput[2] = '888888';
    expect(await verifier.verifyProof(calldata.a, calldata.b, calldata.c, tamperedInput)).to.equal(
      false
    );
  });
});
