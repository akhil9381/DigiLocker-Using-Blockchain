pragma circom 2.1.6;

include "circomlib/circuits/poseidon.circom";

/**
 * Derives a Poseidon(3) credential commitment from:
 * - primaryValue: credential-specific field (e.g., birthYear or hashed attributes)
 * - schemaField: field derived from credential type
 * - salt: random 128-bit blinding salt
 */
template CredentialCommitment() {
    signal input primaryValue;
    signal input schemaField;
    signal input salt;
    signal output commitment;

    component hasher = Poseidon(3);
    hasher.inputs[0] <== primaryValue;
    hasher.inputs[1] <== schemaField;
    hasher.inputs[2] <== salt;

    commitment <== hasher.out;
}
