# Blockchain-Based DigiLocker with Privacy-Preserving ZKP Verification

A decentralized digital document vault and privacy-preserving credential verification platform built as an npm-workspaces monorepo using **React + Tailwind CSS**, **Express + MongoDB**, **AES-256-GCM + Kubo IPFS**, **Solidity (`0.8.24`) on Ethereum**, and **Groth16 Zero-Knowledge Proofs (`Circom` + `snarkjs`)**.

## Workspaces & Architecture

- [`frontend/`](frontend/package.json) — React 18 + Vite 5 + Tailwind CSS SPA providing dedicated portals for **Citizens (`USER`)**, **Institutions (`ISSUER`)**, **Verifiers (`VERIFIER`)**, and **Platform Administrators (`ADMIN`)**, complete with browser-side Groth16 WebAssembly proving (`snarkjs`), MetaMask ECDSA/tx signing (`ethers.js`), QR generation (`qrcode`), and webcam/PNG QR scanning (`jsqr`).
- [`backend/`](backend/package.json) — Express REST API with JWT + `bcryptjs` authentication, strict RBAC, NoSQL operator sanitization, per-document AES-256-GCM envelope encryption, Kubo IPFS client, verification requests workflow, notifications engine, QR verification API, admin governance APIs, and ZKP/Ethereum verification services.
- [`blockchain/`](blockchain/package.json) — Solidity `0.8.24` smart contracts (`IssuerRegistry.sol`, `CredentialRegistry.sol`, plus 5 generated `Groth16Verifier` contracts), Hardhat scripts, deployment/seeding automation, and Mocha/Chai contract tests.
- [`zkp/`](zkp/package.json) — Circom `2.1.6` Poseidon(3) and Poseidon(5) circuits covering **Age**, **Graduation Year**, **CGPA**, **Degree Possession**, and **Credential Validity**, along with `snarkjs` trusted-setup scripts and Mocha circuit tests.
- [`scripts/sync-artifacts.js`](scripts/sync-artifacts.js) — Automated cross-workspace distributor syncing compiled Solidity verifiers, ABIs, deployment manifests, `.wasm` witnesses, `_final.zkey` keys, and `_verification_key.json` files.

## Implemented Feature Set

### Citizen / User Portal
- JWT registration/login, profile & password management, MetaMask wallet challenge linking
- Dashboard statistics (stored documents, active document requests, active credentials, active consents, pending verifier requests, unread notifications)
- **Dual Document Acquisition:**
  - **Request from Authorized Issuer** (`/user/request-documents` & `/user/document-requests`): search on-chain authorized institutions, submit dynamic identification/supporting details (encrypted at rest, Aadhaar guarded), track 7-stage status timeline (`PENDING` through `ISSUED`), cancel, or resubmit clarification responses
  - **Upload Manually** (`/user/documents`): AES-256-GCM encrypted upload/download/inline preview (PDF, PNG, JPEG, WEBP, TXT, JSON) with search, category filter, source filter (`Holder Uploaded` vs `Issuer Issued`), sorting, and archival
- Blockchain document SHA-256 hash anchoring (`registerDocumentHash`) and end-to-end integrity check (IPFS + SHA-256 + on-chain anchor) + document access history
- Verifiable credential wallet with ECDSA issuer signature badge, encrypted certificate attachment download, opaque QR code export (`DIGILOCKER_QR`), and time-limited selective consent shares
- In-browser Groth16 proving for Age Threshold, Graduation Year Threshold, CGPA Threshold, Degree Possession, and Credential Validity
- Incoming verifier request inbox (approve via inline ZKP or selective consent share, or decline) + notification center

### Institution / Issuer Portal
- Institution profile management (institution type, supported document types, authorized officer roster) with Administrator + on-chain `IssuerRegistry` approval governance
- Incoming Document Requests console (`/issuer/requests`): search by request ID / student ID / roll / reg number, assign officers, manual record verification checklist, request clarification info, approve/reject, sign EIP-191 attestation, encrypt official PDF on IPFS, and register commitments on-chain
- Analytics dashboard (total/active/revoked/expired counts & breakdown by credential type)
- Citizen/student search autocomplete
- Issuance of `AGE_VERIFICATION`, `DEGREE_CERTIFICATE`, `MARKSHEET`, `ENROLLMENT_CERTIFICATE`, `IDENTITY_CARD`, `EMPLOYMENT_PROOF`, and `RESIDENCY_PROOF`
- Unified `Poseidon(5)` commitments for academic credentials (`DEGREE_CERTIFICATE` & `MARKSHEET`), MetaMask EIP-191 digital signatures, and optional encrypted IPFS certificate PDF/image attachments
- CSV Bulk Certificate Issuance via single `issueCredentialsBatch(...)` transaction
- Instant on-chain credential revocation (`revokeCredential`) syncing to verifiers and notifying holders

### Verifier Portal
- Verifier registration & organization profile settings
- Create Consent or ZKP verification requests (`DOCUMENT`, `CREDENTIAL`, `ZKP_AGE`, `ZKP_GRADUATION_YEAR`, `ZKP_CGPA`, `ZKP_DEGREE`)
- Live webcam, uploaded PNG, or manual QR code scanner verifying authenticity, on-chain status, issuer signature, and revocation without accessing raw PII
- 5-circuit ZKP verifier panel with fresh anti-replay challenge nonces, off-chain + on-chain `Groth16Verifier.verifyProof(...)` checks, and downloadable JSON compliance reports
- Consented document & selective attribute inspection enforcing view caps, expiration, and instant revocation

### Administrator Portal (`ADMIN`)
- Platform analytics (users by role, pending issuer applications, credential issuance/revocation metrics, 24h security failures) & infrastructure health view (Blockchain block height, IPFS status, loaded ZKP keys)
- Issuer approval workflow (DB approval/rejection + one-click MetaMask on-chain `authorizeIssuer` / `removeIssuerAuthorization`)
- User & Verifier account search and activation/deactivation
- Credential monitor, blockchain transaction (`txHash`) explorer, and suspicious failure event viewer

## Documentation Index

- [System Architecture](docs/architecture.md)
- [Database Schema](docs/database-schema.md)
- [Smart Contracts](docs/smart-contracts.md)
- [REST API Specification](docs/api-spec.md)
- [ZKP Circuit & Proof Design](docs/zkp-design.md)
- [Security Model](docs/security-model.md)
- [Demo & Viva Walkthrough](docs/demo-walkthrough.md)

## Prerequisites

- **Node.js** `>= 20.0.0` and **npm** `>= 10.0.0`
- **Docker** & **Docker Compose** (MongoDB 7 mapped to host port `27018` + Kubo IPFS on `5001` / `8080`)
- **Circom** (`>= 2.1.0`) installed on `PATH` or `~/.cargo/bin/circom.exe`
- **MetaMask** browser extension

> **Port Note:** Docker MongoDB is bound to host port **`27018`** (`MONGO_PORT=27018` in `.env` / `backend/.env`) so it avoids conflict with any local Windows MongoDB service running on `27017`.

## Installation & Execution Instructions

1. Create local `.env` files from `.env.example` at the repository root, `backend/.env.example`, `blockchain/.env.example`, and `frontend/.env.example` (never commit `.env` files).
2. Install workspace dependencies:
   ```bash
   npm install
   ```

### One-Command Start & Stop (Recommended)

- **Start the entire stack** (Docker MongoDB + Kubo IPFS, Hardhat RPC node, contract deployment & seeding, admin seeding, Express backend, and React/Vite frontend):
  ```bash
  npm run start:all
  ```
- **Stop everything cleanly** (terminates tracked Hardhat/backend/frontend processes and stops Docker containers while keeping database & IPFS data):
  ```bash
  npm run stop:all
  ```
- **Stop everything and wipe Docker volumes** (clean database/IPFS reset):
  ```bash
  npm run stop:all:reset
  ```

<details>
<summary>Manual Step-by-Step Startup (Multi-Terminal)</summary>

1. Start MongoDB (`27018`) and Kubo IPFS (`5001`):
   ```bash
   npm run infra:up
   ```
2. Compile all 5 Circom circuits, run Groth16 trusted setup, export Solidity verifiers, and sync artifacts:
   ```bash
   npm run zkp:build
   ```
3. Start the local Hardhat Ethereum node (Terminal 1):
   ```bash
   npm run chain:node
   ```
4. Deploy contracts, seed Hardhat Account `#1` as an authorized institution issuer, and seed the default Platform Administrator (`ADMIN`) account (Terminal 2):
   ```bash
   npm run chain:deploy:local
   npm run chain:seed:local
   npm run seed:admin
   ```
5. Start Backend (`http://localhost:5000`) and Frontend (`http://localhost:5173`):
   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```

</details>

Open `http://localhost:5173` in your browser. Default local dev Admin seeded via `seed:admin`: configure `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `backend/.env` (defaults locally to `admin@digilocker.local`).

## Testing Instructions

Ensure Docker MongoDB (`27018`) and Kubo IPFS (`5001`) are running, and a local Hardhat node is running on `127.0.0.1:8545` (with deployed contracts & seeded issuer `#1`):

- **ZKP circuits (9 Mocha tests across 5 circuits):** `npm run test:zkp`
- **Solidity smart contracts & 5 on-chain Groth16 verifiers (14 Mocha tests):** `npm run test:blockchain`
- **Backend unit & E2E integration tests (10 Jest suites / 24 tests):** `npm run test:backend`
- **Frontend utility tests & Vite production bundle:** `npm run test:frontend` and `npm --workspace=frontend run build`
- **Run all workspace test suites:** `npm test`
