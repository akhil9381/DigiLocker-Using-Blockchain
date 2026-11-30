pragma circom 2.1.6;

include "circomlib/circuits/bitify.circom";
include "circomlib/circuits/comparators.circom";
include "./templates/academicCommitment.circom";

/**
 * Proves cgpaScaled >= minCgpaScaled (integer scaled x100, e.g. 8.00 -> 800) for an authentic
 * academic Poseidon(5) commitment without disclosing exact CGPA, graduationYear, or salt.
 * Bound to verifierNonce to prevent replay attacks.
 */
template CgpaVerification() {
    // Private inputs
    signal input graduationYear;
    signal input cgpaScaled;
    signal input degreeHashField;
    signal input salt;

    // Public inputs
    signal input minCgpaScaled;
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

    // 2. Enforce 16-bit unsigned bounds
    component cgpaBits = Num2Bits(16);
    cgpaBits.in <== cgpaScaled;

    component minCgpaBits = Num2Bits(16);
    minCgpaBits.in <== minCgpaScaled;

    // 3. Enforce 0 <= cgpaScaled <= 1000 and 0 <= minCgpaScaled <= 1000 (10.00 scale)
    component cgpaUpper = LessEqThan(16);
    cgpaUpper.in[0] <== cgpaScaled;
    cgpaUpper.in[1] <== 1000;
    cgpaUpper.out === 1;

    component minUpper = LessEqThan(16);
    minUpper.in[0] <== minCgpaScaled;
    minUpper.in[1] <== 1000;
    minUpper.out === 1;

    // 4. Prove cgpaScaled >= minCgpaScaled
    component thresholdCheck = GreaterEqThan(16);
    thresholdCheck.in[0] <== cgpaScaled;
    thresholdCheck.in[1] <== minCgpaScaled;
    thresholdCheck.out === 1;

    // 5. Quadratic constraint anchoring verifierNonce
    signal nonceBinding;
    nonceBinding <== verifierNonce * verifierNonce;
}

component main { public [minCgpaScaled, schemaField, credentialCommitment, verifierNonce] } = CgpaVerification();
