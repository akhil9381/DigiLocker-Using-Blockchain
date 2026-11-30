pragma circom 2.1.6;

include "circomlib/circuits/bitify.circom";
include "circomlib/circuits/comparators.circom";
include "./templates/academicCommitment.circom";

/**
 * Proves graduationYear >= minGraduationYear for an authentic academic Poseidon(5)
 * commitment without disclosing the exact graduationYear, CGPA, degree details, or salt.
 * Bound to verifierNonce to prevent proof replay.
 */
template GraduationYearVerification() {
    // Private inputs
    signal input graduationYear;
    signal input cgpaScaled;
    signal input degreeHashField;
    signal input salt;

    // Public inputs
    signal input minGraduationYear;
    signal input schemaField;
    signal input credentialCommitment;
    signal input verifierNonce;

    // 1. Bind proof to the on-chain academic Poseidon(5) credentialCommitment
    component commitCheck = AcademicCommitment();
    commitCheck.graduationYear <== graduationYear;
    commitCheck.cgpaScaled <== cgpaScaled;
    commitCheck.degreeHashField <== degreeHashField;
    commitCheck.schemaField <== schemaField;
    commitCheck.salt <== salt;
    commitCheck.commitment === credentialCommitment;

    // 2. Enforce 16-bit unsigned bounds to prevent BN254 field wrap-around
    component yearBits = Num2Bits(16);
    yearBits.in <== graduationYear;

    component minYearBits = Num2Bits(16);
    minYearBits.in <== minGraduationYear;

    // 3. Calendar bounds: 1950 <= graduationYear <= 2100 and 1950 <= minGraduationYear <= 2100
    component yearMinBound = GreaterEqThan(16);
    yearMinBound.in[0] <== graduationYear;
    yearMinBound.in[1] <== 1950;
    yearMinBound.out === 1;

    component yearMaxBound = LessEqThan(16);
    yearMaxBound.in[0] <== graduationYear;
    yearMaxBound.in[1] <== 2100;
    yearMaxBound.out === 1;

    component minYearLower = GreaterEqThan(16);
    minYearLower.in[0] <== minGraduationYear;
    minYearLower.in[1] <== 1950;
    minYearLower.out === 1;

    component minYearUpper = LessEqThan(16);
    minYearUpper.in[0] <== minGraduationYear;
    minYearUpper.in[1] <== 2100;
    minYearUpper.out === 1;

    // 4. Prove graduationYear >= minGraduationYear
    component thresholdCheck = GreaterEqThan(16);
    thresholdCheck.in[0] <== graduationYear;
    thresholdCheck.in[1] <== minGraduationYear;
    thresholdCheck.out === 1;

    // 5. Quadratic constraint anchoring verifierNonce into the proof
    signal nonceBinding;
    nonceBinding <== verifierNonce * verifierNonce;
}

component main { public [minGraduationYear, schemaField, credentialCommitment, verifierNonce] } = GraduationYearVerification();
