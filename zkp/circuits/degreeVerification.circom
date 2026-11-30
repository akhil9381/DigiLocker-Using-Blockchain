pragma circom 2.1.6;

include "./templates/academicCommitment.circom";

/**
 * Proves possession of a valid academic degree credential matching an on-chain
 * Poseidon(5) credentialCommitment without disclosing graduation year, CGPA, or certificate text.
 * Bound to verifierNonce to prevent proof replay across sessions.
 */
template DegreeVerification() {
    // Private inputs
    signal input graduationYear;
    signal input cgpaScaled;
    signal input degreeHashField;
    signal input salt;

    // Public inputs
    signal input schemaField;
    signal input credentialCommitment;
    signal input verifierNonce;

    // 1. Verify academic credential commitment preimage
    component commitCheck = AcademicCommitment();
    commitCheck.graduationYear <== graduationYear;
    commitCheck.cgpaScaled <== cgpaScaled;
    commitCheck.degreeHashField <== degreeHashField;
    commitCheck.schemaField <== schemaField;
    commitCheck.salt <== salt;
    commitCheck.commitment === credentialCommitment;

    // 2. Quadratic constraint anchoring verifierNonce
    signal nonceBinding;
    nonceBinding <== verifierNonce * verifierNonce;
}

component main { public [schemaField, credentialCommitment, verifierNonce] } = DegreeVerification();
