# Security Model

## Authentication, Wallet Identity & RBAC
- **Password Hashing:** `bcryptjs` with cost factor `12`; `passwordHash` excluded via `select: false` and `toJSON` transforms. Password changes verify current password and log audit events.
- **Session Tokens & Sanitization:** JWT bearer authentication (`auth.middleware.js`), Helmet security headers, strict CORS whitelist, and recursive `sanitizeRequest` middleware stripping `$`-prefixed, dotted, and prototype-pollution keys (`__proto__`, `constructor`, `prototype`) from all inputs.
- **RBAC & Governance:** Route-level `authorize(...roles)` isolates `USER`, `ISSUER`, `VERIFIER`, and `ADMIN`. `ADMIN` cannot be self-registered (`400`); new `ISSUER` accounts start `PENDING` until Admin approval and `IssuerRegistry` wallet authorization.
- **Wallet Ownership & Credential Signatures:** Wallet linking verifies a single-use random `walletNonce` signature (`ethers.verifyMessage`). Credentials support EIP-191 ECDSA `issuerSignature` attestations over non-PII canonical payloads (`DigiLocker-Credential-Attestation:v1|...`).

## Document, Attachment & Claim Encryption
- **Algorithm:** AES-256-GCM envelope encryption (`crypto.service.js`).
- **Key Isolation:** Every document, credential claim bundle, and credential certificate attachment gets a fresh 256-bit DEK and 96-bit IV bound to owner/subject `userId` as Additional Authenticated Data (AAD), wrapped by `MASTER_ENCRYPTION_KEY` (KEK).
- **Zero Plaintext on IPFS:** Only ciphertext blobs are pinned under `'encrypted.bin'`. Plaintext SHA-256 digests are verified in constant time (`crypto.timingSafeEqual`) on every download, preview, shared consent download, and integrity check.
- **Immutable Blockchain Hash Anchoring:** Document SHA-256 digests can be registered on `CredentialRegistry.registerDocumentHash` without storing filenames or user PII on-chain.

## Consent, QR Privacy & Audit Trail
- **Explicit Consent & Verification Requests:** Verifiers never access user credentials/documents unconditionally. Selective disclosure filters strictly by `allowedAttributes`, forbids `salt`, and enforces expiry and `maxAccessCount`.
- **Opaque QR References:** QR codes encode only `{ type: "DIGILOCKER_QR", ref: "<32-hex>" }`. `/credentials/qr/:ref` returns only public blockchain authenticity, issuer signature status, and revocation status—zero PII or encryption keys.
- **Rate Limiting & Secret Hygiene:** Express rate limiters guard `/auth/*`, `/api/*`, and `/zkp/verify`. `.gitignore` excludes `.env*`, private keys, `.zkey`/`.ptau`/`.wasm`/`.wtns`/`.r1cs`, synced artifacts, and `frontend/dist/`.
