pragma circom 2.1.6;

include "circomlib/circuits/poseidon.circom";

/**
 * Derives a unified Poseidon(5) academic commitment binding:
 * - graduationYear: numeric year (e.g. 2025)
 * - cgpaScaled: integer CGPA * 100 (e.g. 8.50 -> 850)
 * - degreeHashField: SHA-256 attribute digest shifted into BN254 field
 * - schemaField: field derived from credential type
 * - salt: random 128-bit blinding salt
 */
template AcademicCommitment() {
    signal input graduationYear;
    signal input cgpaScaled;
    signal input degreeHashField;
    signal input schemaField;
    signal input salt;
    signal output commitment;

    component hasher = Poseidon(5);
    hasher.inputs[0] <== graduationYear;
    hasher.inputs[1] <== cgpaScaled;
    hasher.inputs[2] <== degreeHashField;
    hasher.inputs[3] <== schemaField;
    hasher.inputs[4] <== salt;

    commitment <== hasher.out;
}
