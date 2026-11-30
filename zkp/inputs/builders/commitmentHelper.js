'use strict';

const crypto = require('crypto');
const { ethers } = require('ethers');
const { poseidon3, poseidon5 } = require('poseidon-lite');

function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalStringify).join(',')}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`).join(',')}}`;
}

function sha256Json(value) {
  return crypto.createHash('sha256').update(canonicalStringify(value)).digest('hex');
}

function deriveSchemaField(credentialType) {
  const hash = ethers.keccak256(ethers.toUtf8Bytes(String(credentialType)));
  return (BigInt(hash) >> 3n).toString();
}

function deriveAttributeHash(attributes) {
  const digestHex = sha256Json(attributes);
  return (BigInt(`0x${digestHex}`) >> 3n).toString();
}

function scaleCgpa(cgpa) {
  const parsed = Number(cgpa);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 10) {
    throw new Error('CGPA must be a finite number between 0 and 10');
  }
  return Math.round(parsed * 100);
}

function computePoseidonCommitment({ primaryValue, schemaField, salt }) {
  return poseidon3([BigInt(primaryValue), BigInt(schemaField), BigInt(salt)]).toString();
}

function computeAcademicCommitment({
  graduationYear,
  cgpaScaled,
  degreeHashField,
  schemaField,
  salt,
}) {
  return poseidon5([
    BigInt(graduationYear),
    BigInt(cgpaScaled),
    BigInt(degreeHashField),
    BigInt(schemaField),
    BigInt(salt),
  ]).toString();
}

function fieldToBytes32(fieldValue) {
  return ethers.zeroPadValue(ethers.toBeHex(BigInt(fieldValue)), 32).toLowerCase();
}

function bytes32ToField(bytes32Hex) {
  return BigInt(bytes32Hex).toString();
}

module.exports = {
  deriveSchemaField,
  deriveAttributeHash,
  scaleCgpa,
  computePoseidonCommitment,
  computeAcademicCommitment,
  fieldToBytes32,
  bytes32ToField,
};
