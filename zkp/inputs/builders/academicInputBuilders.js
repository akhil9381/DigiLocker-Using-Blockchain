'use strict';

const {
  computeAcademicCommitment,
  deriveAttributeHash,
  deriveSchemaField,
  scaleCgpa,
} = require('./commitmentHelper');

function resolveAcademicPreimage({
  attributes,
  graduationYear,
  cgpa,
  cgpaScaled,
  degreeHashField,
  salt,
  credentialType = 'DEGREE_CERTIFICATE',
  schemaField = deriveSchemaField(credentialType),
  credentialCommitment,
}) {
  const resolvedYear = Number(
    graduationYear !== undefined ? graduationYear : attributes?.graduationYear
  );
  if (!Number.isInteger(resolvedYear) || resolvedYear < 1950 || resolvedYear > 2100) {
    throw new Error('graduationYear must be an integer between 1950 and 2100');
  }

  const resolvedCgpaScaled =
    cgpaScaled !== undefined
      ? Number(cgpaScaled)
      : scaleCgpa(cgpa !== undefined ? cgpa : (attributes?.cgpa ?? attributes?.gpa ?? 0));

  const resolvedDegreeHashField = degreeHashField || deriveAttributeHash(attributes || {});

  const commitment =
    credentialCommitment ||
    computeAcademicCommitment({
      graduationYear: resolvedYear,
      cgpaScaled: resolvedCgpaScaled,
      degreeHashField: resolvedDegreeHashField,
      schemaField,
      salt,
    });

  return {
    graduationYear: String(resolvedYear),
    cgpaScaled: String(resolvedCgpaScaled),
    degreeHashField: String(resolvedDegreeHashField),
    salt: String(salt),
    schemaField: String(schemaField),
    credentialCommitment: String(commitment),
  };
}

function buildGraduationYearInput({ minGraduationYear = 2020, verifierNonce, ...rest }) {
  const base = resolveAcademicPreimage(rest);
  return {
    graduationYear: base.graduationYear,
    cgpaScaled: base.cgpaScaled,
    degreeHashField: base.degreeHashField,
    salt: base.salt,
    minGraduationYear: String(minGraduationYear),
    schemaField: base.schemaField,
    credentialCommitment: base.credentialCommitment,
    verifierNonce: String(verifierNonce),
  };
}

function buildCgpaInput({ minCgpa = 8.0, minCgpaScaled, verifierNonce, ...rest }) {
  const base = resolveAcademicPreimage(rest);
  const resolvedMinScaled =
    minCgpaScaled !== undefined ? Number(minCgpaScaled) : scaleCgpa(minCgpa);

  return {
    graduationYear: base.graduationYear,
    cgpaScaled: base.cgpaScaled,
    degreeHashField: base.degreeHashField,
    salt: base.salt,
    minCgpaScaled: String(resolvedMinScaled),
    schemaField: base.schemaField,
    credentialCommitment: base.credentialCommitment,
    verifierNonce: String(verifierNonce),
  };
}

function buildDegreeInput({ verifierNonce, ...rest }) {
  const base = resolveAcademicPreimage(rest);
  return {
    graduationYear: base.graduationYear,
    cgpaScaled: base.cgpaScaled,
    degreeHashField: base.degreeHashField,
    salt: base.salt,
    schemaField: base.schemaField,
    credentialCommitment: base.credentialCommitment,
    verifierNonce: String(verifierNonce),
  };
}

module.exports = {
  resolveAcademicPreimage,
  buildGraduationYearInput,
  buildCgpaInput,
  buildDegreeInput,
};
