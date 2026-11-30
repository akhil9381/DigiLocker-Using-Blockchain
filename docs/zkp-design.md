# Zero-Knowledge Proof Design

## Proving System & Commitment Schemes
- **Proving Scheme:** Groth16 over BN254 (`circom` 2.1.6 + `snarkjs` 0.7.x, power-12 Powers of Tau `pot12_final.ptau`).
- **Dual Commitment Architecture (`backend/src/utils/zkpCommitment.js` & `zkp/inputs/builders/commitmentHelper.js`):**
  1. **`CredentialCommitment()` (`Poseidon(3)`):** `Poseidon(3)([primaryValue, schemaField, salt])` for `AGE_VERIFICATION` (`primaryValue = birthYear`) and generic credentials (`IDENTITY_CARD`, `EMPLOYMENT_PROOF`, `RESIDENCY_PROOF`, `ENROLLMENT_CERTIFICATE`).
  2. **`AcademicCommitment()` (`Poseidon(5)`):** `Poseidon(5)([graduationYear, cgpaScaled, degreeHashField, schemaField, salt])` for `DEGREE_CERTIFICATE` and `MARKSHEET` (`cgpaScaled = Math.round(cgpa * 100)`, e.g. `8.50 -> 850`). A single on-chain commitment supports all 3 academic circuits seamlessly!

## All 5 Circuits

### 1. `ageVerification.circom` (Use Case A — Age >= MinAge)
- **Private:** `birthYear`, `salt`
- **Public (`[0..3]`):** `currentYear`, `minAge`, `schemaField`, `credentialCommitment`
- **Checks:** `Poseidon(3)` commitment match, `Num2Bits(16)` range bounds (`1900 <= birthYear <= currentYear <= 3000`, `minAge <= 150`), and `currentYear - birthYear >= minAge`.

### 2. `graduationYearVerification.circom` (Use Case B — Graduation Year >= MinYear)
- **Private:** `graduationYear`, `cgpaScaled`, `degreeHashField`, `salt`
- **Public (`[0..3]`):** `minGraduationYear`, `schemaField`, `credentialCommitment`, `verifierNonce`
- **Checks:** `Poseidon(5)` academic commitment match, `Num2Bits(16)` range bounds (`1950 <= graduationYear, minGraduationYear <= 2100`), `graduationYear >= minGraduationYear`, and quadratic `verifierNonce` binding.

### 3. `cgpaVerification.circom` (Use Case C — CGPA >= Threshold)
- **Private:** `graduationYear`, `cgpaScaled`, `degreeHashField`, `salt`
- **Public (`[0..3]`):** `minCgpaScaled`, `schemaField`, `credentialCommitment`, `verifierNonce`
- **Checks:** `Poseidon(5)` academic commitment match, `Num2Bits(16)` range bounds (`0 <= cgpaScaled, minCgpaScaled <= 1000`), `cgpaScaled >= minCgpaScaled`, and quadratic `verifierNonce` binding.

### 4. `degreeVerification.circom` (Use Case D — Valid Degree Possession)
- **Private:** `graduationYear`, `cgpaScaled`, `degreeHashField`, `salt`
- **Public (`[0..2]`):** `schemaField`, `credentialCommitment`, `verifierNonce`
- **Checks:** Proves possession of an authentic `Poseidon(5)` academic credential from an authorized issuer without revealing graduation year, CGPA, degree title, or certificate text, bound to `verifierNonce`.

### 5. `credentialValidity.circom` (Generic Possession & Anti-Replay)
- **Private:** `attributeHash`, `salt`
- **Public (`[0..2]`):** `schemaField`, `credentialCommitment`, `verifierNonce`
- **Checks:** `Poseidon(3)` commitment match + `verifierNonce` binding.

## Security Guarantees
- **Anti-Forgery:** Every circuit proves knowledge of the secret blinding `salt` and attributes hashing to `credentialCommitment`, which is verified live against `CredentialRegistry.verifyCredentialStatus(bytes32)`. A user cannot forge proofs from fabricated data unless an authorized issuer registered that commitment on Ethereum.
- **Anti-Replay:** `graduationYearVerification`, `cgpaVerification`, `degreeVerification`, and `credentialValidity` bind to a fresh random 128-bit `verifierNonce` enforced inside `VerificationRequest` approvals.
- **Instant Revocation Enforcement:** Even mathematically valid proofs fail (`REVOKED_ON_CHAIN`) immediately after an issuer calls `CredentialRegistry.revokeCredential(...)`.
