'use strict';

const { ethers } = require('ethers');
const { poseidon3, poseidon5 } = require('poseidon-lite');
const { sha256Json } = require('./hash');
const ApiError = require('./ApiError');

const ACADEMIC_TYPES = new Set(['DEGREE_CERTIFICATE', 'MARKSHEET']);

function deriveSchemaField(credentialType) {
  const hash = ethers.keccak256(ethers.toUtf8Bytes(String(credentialType)));
  return (BigInt(hash) >> 3n).toString();
}

function deriveAttributeHash(attributes) {
  const digestHex = sha256Json(attributes);
  return (BigInt(`0x${digestHex}`) >> 3n).toString();
}

function scaleCgpaValue(rawCgpa) {
  const parsed = Number(rawCgpa);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 10) {
    throw new ApiError(
      400,
      'Academic credential requires a numeric CGPA/GPA between 0 and 10',
      'INVALID_ATTRIBUTES'
    );
  }
  return Math.round(parsed * 100);
}

function derivePrimaryValue({ credentialType, attributes }) {
  if (credentialType === 'AGE_VERIFICATION') {
    const birthYear = Number(attributes?.birthYear);
    const maxYear = new Date().getUTCFullYear() + 1;
    if (!Number.isInteger(birthYear) || birthYear < 1900 || birthYear > maxYear) {
      throw new ApiError(
        400,
        `AGE_VERIFICATION requires an integer birthYear between 1900 and ${maxYear}`,
        'INVALID_ATTRIBUTES'
      );
    }
    return String(birthYear);
  }
  return deriveAttributeHash(attributes);
}

function decimalToBytes32(decimalString) {
  return ethers.zeroPadValue(ethers.toBeHex(BigInt(decimalString)), 32).toLowerCase();
}

function bytes32ToDecimal(bytes32Hex) {
  return BigInt(bytes32Hex).toString();
}

function computeCredentialCommitment({ credentialType, attributes, salt }) {
  const schemaField = deriveSchemaField(credentialType);

  if (ACADEMIC_TYPES.has(credentialType)) {
    const graduationYear = Number(attributes?.graduationYear);
    if (!Number.isInteger(graduationYear) || graduationYear < 1950 || graduationYear > 2100) {
      throw new ApiError(
        400,
        `${credentialType} requires an integer graduationYear between 1950 and 2100`,
        'INVALID_ATTRIBUTES'
      );
    }

    const rawCgpa = attributes?.cgpa !== undefined ? attributes.cgpa : attributes?.gpa;
    if (rawCgpa === undefined || rawCgpa === null || String(rawCgpa).trim() === '') {
      throw new ApiError(
        400,
        `${credentialType} requires a numeric cgpa (or gpa) between 0 and 10`,
        'INVALID_ATTRIBUTES'
      );
    }
    const cgpaScaled = scaleCgpaValue(rawCgpa);
    const degreeHashField = deriveAttributeHash(attributes);
    const commitmentDecimal = poseidon5([
      BigInt(graduationYear),
      BigInt(cgpaScaled),
      BigInt(degreeHashField),
      BigInt(schemaField),
      BigInt(salt),
    ]).toString();

    return {
      commitmentScheme: 'POSEIDON_5_ACADEMIC',
      primaryValue: degreeHashField,
      graduationYear: String(graduationYear),
      cgpaScaled: String(cgpaScaled),
      degreeHashField,
      schemaField,
      commitmentDecimal,
      commitmentBytes32: decimalToBytes32(commitmentDecimal),
    };
  }

  const primaryValue = derivePrimaryValue({ credentialType, attributes });
  const commitmentDecimal = poseidon3([
    BigInt(primaryValue),
    BigInt(schemaField),
    BigInt(salt),
  ]).toString();

  return {
    commitmentScheme: credentialType === 'AGE_VERIFICATION' ? 'POSEIDON_3_AGE' : 'POSEIDON_3_GENERIC',
    primaryValue,
    schemaField,
    commitmentDecimal,
    commitmentBytes32: decimalToBytes32(commitmentDecimal),
  };
}

module.exports = {
  ACADEMIC_TYPES,
  deriveSchemaField,
  deriveAttributeHash,
  scaleCgpaValue,
  derivePrimaryValue,
  decimalToBytes32,
  bytes32ToDecimal,
  computeCredentialCommitment,
};
