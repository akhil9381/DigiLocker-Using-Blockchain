'use strict';

const {
  computePoseidonCommitment,
  deriveAttributeHash,
  deriveSchemaField,
} = require('./commitmentHelper');

function buildCredentialValidityInput({
  attributes,
  attributeHash,
  salt,
  credentialType = 'DEGREE_CERTIFICATE',
  schemaField = deriveSchemaField(credentialType),
  credentialCommitment,
  verifierNonce,
}) {
  const resolvedAttrHash = attributeHash || deriveAttributeHash(attributes);
  const commitment =
    credentialCommitment ||
    computePoseidonCommitment({
      primaryValue: resolvedAttrHash,
      schemaField,
      salt,
    });

  return {
    attributeHash: String(resolvedAttrHash),
    salt: String(salt),
    schemaField: String(schemaField),
    credentialCommitment: String(commitment),
    verifierNonce: String(verifierNonce),
  };
}

module.exports = {
  buildCredentialValidityInput,
};
