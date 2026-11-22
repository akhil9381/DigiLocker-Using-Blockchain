# REST API Specification

Base URL: `/api/v1`

## Authentication
- `POST /auth/register` — Register account (`USER`, `ISSUER`, `VERIFIER`)
- `POST /auth/login` — Authenticate and receive JWT
- `GET /auth/me` — Get current authenticated user profile
- `POST /auth/wallet` — Link/verify Ethereum wallet signature

## Documents
- `POST /documents` — Upload file, encrypt with AES-256-GCM, pin ciphertext to IPFS
- `GET /documents` — List owned documents
- `GET /documents/:id/download` — Decrypt (if owner or valid consent) and verify SHA-256

## Credentials & ZKP
- `POST /credentials` — Record issued credential linked to on-chain `txHash` (`ISSUER`)
- `PATCH /credentials/:id/revoke` — Sync on-chain revocation status (`ISSUER`)
- `GET /credentials/:id/status` — Check MongoDB + live on-chain commitment & revocation status
- `POST /zkp/verify` — Verify Groth16 proof and cross-check on-chain non-revocation

## Consent & Audit
- `POST /consents` | `GET /consents` | `DELETE /consents/:id` — Manage time-bound shares
- `GET /audit/logs` | `GET /audit/verifications` — Role-scoped audit & verification history
