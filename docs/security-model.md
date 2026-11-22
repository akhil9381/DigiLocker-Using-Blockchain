# Security Model

## Cryptographic Controls
- **Passwords:** Hashed with `bcrypt` (cost factor >= 12).
- **Sessions:** Short-lived signed JWTs (`Authorization: Bearer <token>`), role-checked via `rbac.middleware.js`.
- **Document Storage:** AES-256-GCM envelope encryption (`crypto.service.js`):
  - Unique random 256-bit Data Encryption Key (DEK) + 96-bit IV per file.
  - GCM authentication tag detects any ciphertext tampering on IPFS retrieval.
  - DEK wrapped with `MASTER_ENCRYPTION_KEY` (KEK); upgradeable to KMS/Vault in production.
- **Integrity:** Plaintext SHA-256 hash stored and verified on decryption.

## Privacy & Access Controls
- IPFS receives only encrypted bytes; no unencrypted PII is written to IPFS or Ethereum.
- ZKP proofs are generated in the user's browser (`frontend/src/hooks/useZkpProver.js`).
- Consent shares are time-bounded and immediately revocable via `ConsentShare`.
- Sensitive files (`.env`, private keys, `.wtns`, real `proof*.json`) are excluded via `.gitignore`.
