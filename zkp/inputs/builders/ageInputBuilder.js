'use strict';

const { computePoseidonCommitment, deriveSchemaField } = require('./commitmentHelper');

function buildAgeVerificationInput({
  birthYear,
  salt,
  currentYear = new Date().getUTCFullYear(),
  minAge = 18,
  schemaField = deriveSchemaField('AGE_VERIFICATION'),
  credentialCommitment,
}) {
  const commitment =
    credentialCommitment ||
    computePoseidonCommitment({
      primaryValue: birthYear,
      schemaField,
      salt,
    });

  return {
    birthYear: String(birthYear),
    salt: String(salt),
    currentYear: String(currentYear),
    minAge: String(minAge),
    schemaField: String(schemaField),
    credentialCommitment: String(commitment),
  };
}

module.exports = {
  buildAgeVerificationInput,
};
