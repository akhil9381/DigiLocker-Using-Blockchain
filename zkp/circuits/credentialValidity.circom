pragma circom 2.1.6;

include "./templates/credentialCommitment.circom";

/**
 * Proves possession of valid credential claims matching an on-chain Poseidon commitment
 * and binds the proof to a fresh verifierNonce to prevent proof replay across sessions.
 */
template CredentialValidity() {
    // Private inputs
    signal input attributeHash;
    signal input salt;

    // Public inputs
    signal input schemaField;
    signal input credentialCommitment;
    signal input verifierNonce;

    // 1. Verify knowledge of preimage for credentialCommitment
    component commitCheck = CredentialCommitment();
    commitCheck.primaryValue <== attributeHash;
    commitCheck.schemaField <== schemaField;
    commitCheck.salt <== salt;
    commitCheck.commitment === credentialCommitment;

    // 2. Quadratic constraint anchoring verifierNonce into the R1CS proof
    signal nonceBinding;
    nonceBinding <== verifierNonce * verifierNonce;
}

component main { public [schemaField, credentialCommitment, verifierNonce] } = CredentialValidity();
