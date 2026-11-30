pragma circom 2.1.6;

include "circomlib/circuits/bitify.circom";
include "circomlib/circuits/comparators.circom";
include "./templates/credentialCommitment.circom";

/**
 * Proves (currentYear - birthYear >= minAge) while proving knowledge of (birthYear, salt)
 * matching the public Poseidon credentialCommitment, without disclosing birthYear or salt.
 */
template AgeVerification() {
    // Private inputs
    signal input birthYear;
    signal input salt;

    // Public inputs
    signal input currentYear;
    signal input minAge;
    signal input schemaField;
    signal input credentialCommitment;

    // 1. Verify knowledge of preimage for credentialCommitment
    component commitCheck = CredentialCommitment();
    commitCheck.primaryValue <== birthYear;
    commitCheck.schemaField <== schemaField;
    commitCheck.salt <== salt;
    commitCheck.commitment === credentialCommitment;

    // 2. Enforce 16-bit unsigned bounds to prevent BN254 modular arithmetic wrap-around
    component birthBits = Num2Bits(16);
    birthBits.in <== birthYear;

    component currentBits = Num2Bits(16);
    currentBits.in <== currentYear;

    component minAgeBits = Num2Bits(16);
    minAgeBits.in <== minAge;

    // 3. Reasonable calendar & age bounds: 1900 <= birthYear <= currentYear <= 3000, minAge <= 150
    component birthMinCheck = GreaterEqThan(16);
    birthMinCheck.in[0] <== birthYear;
    birthMinCheck.in[1] <== 1900;
    birthMinCheck.out === 1;

    component birthOrderCheck = LessEqThan(16);
    birthOrderCheck.in[0] <== birthYear;
    birthOrderCheck.in[1] <== currentYear;
    birthOrderCheck.out === 1;

    component currentMaxCheck = LessEqThan(16);
    currentMaxCheck.in[0] <== currentYear;
    currentMaxCheck.in[1] <== 3000;
    currentMaxCheck.out === 1;

    component minAgeMaxCheck = LessEqThan(16);
    minAgeMaxCheck.in[0] <== minAge;
    minAgeMaxCheck.in[1] <== 150;
    minAgeMaxCheck.out === 1;

    // 4. Prove derived age >= minAge
    signal age;
    age <== currentYear - birthYear;

    component ageCheck = GreaterEqThan(16);
    ageCheck.in[0] <== age;
    ageCheck.in[1] <== minAge;
    ageCheck.out === 1;
}

component main { public [currentYear, minAge, schemaField, credentialCommitment] } = AgeVerification();
