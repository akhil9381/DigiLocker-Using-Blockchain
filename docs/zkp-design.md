# Zero-Knowledge Proof Design

## Proving Scheme
- **System:** Groth16 over BN254 using `circom` + `snarkjs`.
- **Hashing:** Poseidon hash (`circomlib`) for ZK-friendly commitment derivation.

## Circuits

### 1. `ageVerification.circom`
- **Private Signals:** `birthYear`, `salt`
- **Public Signals:** `currentYear`, `minAge`, `credentialCommitment`
- **Constraints:**
  1. `credentialCommitment === Poseidon(birthYear, salt)` (binds proof to on-chain credential).
  2. `currentYear - birthYear >= minAge` (proves age threshold without revealing `birthYear`).

### 2. `credentialValidity.circom`
- **Private Signals:** `attributeValue`, `salt`
- **Public Signals:** `expectedClaimHash`, `credentialCommitment`
- **Constraints:** Verifies commitment integrity and attribute match without exposing raw credential fields.

## Verification Rule
A proof is valid **only if** both:
1. `snarkjs.groth16.verify` returns `true` for `verification_key.json`, **and**
2. `CredentialRegistry.sol` confirms `credentialCommitment` is registered and `revoked == false`.
