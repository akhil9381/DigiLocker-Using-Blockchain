# Smart Contract Documentation

All contracts target Solidity `^0.8.24` and are deployed via [`blockchain/scripts/deploy.js`](../blockchain/scripts/deploy.js). Zero personal identifiable information (PII) or plaintext file contents are stored on-chain.

## 1. `IssuerRegistry.sol`
Inherits OpenZeppelin `Ownable` and implements `IIssuerRegistry`.

- **Access Control:** Mutating operations are restricted strictly to `onlyOwner`.
- **Functions:**
  - `authorizeIssuer(address issuer, string name, string metadataURI)` — Registers/reactivates an institution wallet and emits `IssuerRegistered` + `IssuerAuthorized`.
  - `removeIssuerAuthorization(address issuer)` — Suspends an issuer wallet immediately and emits `IssuerStatusUpdated` + `IssuerAuthorizationRemoved`.
  - `registerIssuer(...)` & `setIssuerStatus(address, bool)` — Backward-compatible governance methods sharing internal state transitions.
  - `isAuthorizedIssuer(address)` (view) — Returns `true` only if active.
  - `getIssuer(address)` & `getAllIssuers()` (view) — Returns `IssuerInfo` structs and address allowlist.

## 2. `CredentialRegistry.sol`
References immutable `IIssuerRegistry` and implements `ICredentialRegistry`.

- **Access Control & Validation:**
  - Issuance (`issueCredential`, `registerCredential`, `issueCredentialsBatch`) enforces `issuerRegistry.isAuthorizedIssuer(msg.sender)`.
  - Revocation (`revokeCredential`) enforces `record.issuer == msg.sender`, preventing third parties or other issuers from revoking another institution's credential.
  - Rejects zero hashes, duplicate commitments, past expiry timestamps, empty batches, oversized batches (`> 50`), and mismatched batch array lengths.
- **Credential Functions:**
  - `issueCredential(bytes32 commitment, bytes32 subjectHash, bytes32 schemaHash, uint64 expiresAt)` & `registerCredential(...)`
  - `issueCredentialsBatch(bytes32[] commitments, bytes32[] subjectHashes, bytes32[] schemaHashes, uint64[] expiresAts)` — Emits `CredentialIssued` per item + `BatchCredentialsIssued`.
  - `revokeCredential(bytes32 commitment, string reason)` — Sets `revoked = true` permanently and emits `CredentialRevoked`.
  - `verifyCredential(bytes32 commitment)` -> `(bool valid, address issuer, uint64 issuedAt)`
  - `verifyCredentialStatus(bytes32 commitment)` -> `(bool exists, bool active, bool revoked, bool expired, address issuer, uint64 issuedAt, uint64 expiresAt)`
  - `getCredentialStatus(bytes32 commitment)` -> `(CredentialState state, address issuer, uint64 issuedAt, uint64 expiresAt, uint64 revokedAt)` where `CredentialState` is `{ NOT_FOUND, ACTIVE, REVOKED, EXPIRED, ISSUER_SUSPENDED }`.
  - `isCredentialActive(bytes32)` & `getCredential(bytes32)`
- **Document Integrity Anchoring Functions:**
  - `registerDocumentHash(bytes32 documentHash, bytes32 ownerHash)` — Anchors SHA-256 digest of a document alongside hashed owner ID (`DocumentAlreadyAnchored` on duplicates) and emits `DocumentHashAnchored`.
  - `verifyDocumentHash(bytes32 documentHash)` -> `(bool exists, bytes32 ownerHash, address anchoredBy, uint64 anchoredAt)`

## 3. On-Chain Groth16 Verifiers (`blockchain/contracts/verifiers/`)
Exported from Circom circuits via `snarkjs`:
- `AgeVerificationVerifier.sol` (`verifyProof(a, b, c, input[4])`)
- `GraduationYearVerifier.sol` (`verifyProof(a, b, c, input[4])`)
- `CgpaVerificationVerifier.sol` (`verifyProof(a, b, c, input[4])`)
- `DegreeVerificationVerifier.sol` (`verifyProof(a, b, c, input[3])`)
- `CredentialValidityVerifier.sol` (`verifyProof(a, b, c, input[3])`)
