# System Architecture

## Overview

The platform separates cryptographic trust anchors, private off-chain ZKP witness computation, authenticated encrypted storage, and role-based web API orchestration across four workspaces:

```
┌────────────────────────────────────────────────────────────────────────────┐
│                        Frontend SPA (React 18 + Vite)                      │
│  User Portal │ Issuer Portal │ Verifier Portal (QR + ZKP) │ Admin Console │
│  snarkjs Groth16 WASM Prover   │   ethers.js MetaMask Signer   │  jsQR     │
└───────────────────────────────┬────────────────────────────────────────────┘
                                │ HTTPS + JWT Bearer + Helmet + Sanitization
┌───────────────────────────────▼────────────────────────────────────────────┐
│                   Backend API (Express + Node.js)                          │
│  Auth/RBAC │ Docs + Integrity │ Credentials + Bulk + QR │ Requests & Notif │
│  AES-256-GCM Envelope Crypto  │ Groth16 Verifier Engine │ Admin Analytics  │
└──────┬─────────────────────────────┬──────────────────────────┬────────────┘
       │                             │                          │
┌──────▼──────┐             ┌────────▼────────┐        ┌────────▼────────┐
│  MongoDB 7  │             │   Kubo IPFS     │        │  Ethereum EVM   │
│  (Port 27018│             │  (Port 5001)    │        │  (Hardhat 8545) │
│  Metadata,  │             │  Ciphertext     │        │ IssuerRegistry  │
│  Consents,  │             │  Blobs Only     │        │ CredentialReg.  │
│  AuditLogs) │             │                 │        │ 5 Groth16 Ver.  │
└─────────────┘             └─────────────────┘        └─────────────────┘
```

## Core Data Flows

1. **Encrypted Vault & Document Integrity Flow:**
   - Upload buffers are hashed (`SHA-256`), encrypted in memory with fresh per-file 256-bit DEKs bound via owner `userId` AAD (AES-256-GCM), wrapped by `MASTER_ENCRYPTION_KEY`, and pinned as anonymized binary ciphertext to Kubo IPFS.
   - Optionally, the document owner registers the 32-byte `SHA-256` hash (`bytes32`) + `keccak256(ownerId)` on `CredentialRegistry.registerDocumentHash(...)` for immutable proof-of-existence.
2. **Signed Academic/Identity Credential Issuance:**
   - Issuer searches student, prepares commitments (`Poseidon(3)` for age/generic or `Poseidon(5)` for `DEGREE_CERTIFICATE`/`MARKSHEET`), signs the canonical non-PII message (`DigiLocker-Credential-Attestation:v1|...`) via MetaMask, anchors the commitment on `CredentialRegistry.sol`, and optionally attaches an encrypted certificate PDF/image on IPFS.
   - Bulk CSV issuance commits up to 50 credentials in a single `issueCredentialsBatch(...)` transaction.
3. **Privacy-Preserving ZKP Proving & Dual Verification:**
   - Holder decrypts their claims over authenticated JWT, generates a Groth16 proof in-browser using synced `.wasm` + `.zkey` files (`snarkjs`), and shares only `{ circuitName, proof, publicSignals }`.
   - Verifier submits proofs to `POST /api/v1/zkp/verify`, which validates bounds, executes `snarkjs.groth16.verify`, checks `CredentialRegistry.verifyCredentialStatus` for revocation/expiry/issuer standing, and optionally verifies the proof directly on-chain against the corresponding deployed `*Verifier.sol`.
4. **QR Code Verification Flow:**
   - Holder displays/downloads an opaque QR PNG encoding `{ "type": "DIGILOCKER_QR", "ref": "<32-hex-token>" }`.
   - Verifier scans via webcam or image upload (`jsqr`) -> `GET /api/v1/credentials/qr/:ref` returns live blockchain validity, issuer signature check, and revocation status without leaking private attributes or encryption keys.

## Trust Boundaries

1. **Zero Plaintext on IPFS:** Only AES-256-GCM ciphertext is uploaded to IPFS.
2. **Zero PII on Blockchain or Inside QR Codes:** Contracts and QR codes hold only cryptographic commitments (`bytes32`), issuer addresses, opaque references, timestamps, and booleans.
3. **Private Witness Isolation:** Birth year, exact CGPA, graduation year, private attributes, and `salt` remain strictly within the user's browser during ZKP generation.
4. **Verifier Isolation:** Verifiers never gain access to vault documents or credentials outside explicit `VerificationRequest` approval, `ConsentShare` attribute allowlists, or submitted ZKP/QR checks.
