# Blockchain-Based DigiLocker with Privacy-Preserving ZKP Verification

A decentralized digital document vault and privacy-preserving credential verification platform built as an npm-workspaces monorepo using **React + Tailwind CSS**, **Express + MongoDB**, **AES-256-GCM + Kubo IPFS**, **Solidity (`0.8.24`) on Ethereum**, and **Groth16 Zero-Knowledge Proofs (`Circom` + `snarkjs`)**.

---

## Workspaces & Architecture

- [`frontend/`](frontend/package.json) — React 18 + Vite 5 + Tailwind CSS SPA providing dedicated portals for **Citizens (`USER`)**, **Institutions (`ISSUER`)**, **Verifiers (`VERIFIER`)**, and **Platform Administrators (`ADMIN`)**, complete with browser-side Groth16 WebAssembly proving (`snarkjs`), MetaMask ECDSA/tx signing (`ethers.js`), QR generation (`qrcode`), and webcam/PNG QR scanning (`jsqr`).
- [`backend/`](backend/package.json) — Express REST API with JWT + `bcryptjs` authentication, strict RBAC, NoSQL operator sanitization, per-document AES-256-GCM envelope encryption, Kubo IPFS client, issuer document requests, verification requests workflow, notifications engine, QR verification API, admin governance APIs, and ZKP/Ethereum verification services.
- [`blockchain/`](blockchain/package.json) — Solidity `0.8.24` smart contracts (`IssuerRegistry.sol`, `CredentialRegistry.sol`, plus 5 generated `Groth16Verifier` contracts), Hardhat scripts, deployment/seeding automation, and Mocha/Chai contract tests.
- [`zkp/`](zkp/package.json) — Circom `2.1.6` Poseidon(3) and Poseidon(5) circuits covering **Age**, **Graduation Year**, **CGPA**, **Degree Possession**, and **Credential Validity**, along with `snarkjs` trusted-setup scripts and Mocha circuit tests.
- [`scripts/sync-artifacts.js`](scripts/sync-artifacts.js) — Automated cross-workspace distributor syncing compiled Solidity verifiers, ABIs, deployment manifests, `.wasm` witnesses, `_final.zkey` keys, and `_verification_key.json` files.

### Local Services & Ports

| Service | Endpoint / Port | Managed By |
| :--- | :--- | :--- |
| **Frontend Web App (Vite)** | `http://localhost:5173` | `frontend` workspace |
| **Backend REST API (Express)** | `http://localhost:5000/api/v1/health` | `backend` workspace |
| **Hardhat Ethereum RPC** | `http://127.0.0.1:8545` (Chain ID `31337`) | `blockchain` workspace |
| **Kubo IPFS API / Gateway** | `http://127.0.0.1:5001` / `8080` | Docker (`digilocker-ipfs`) |
| **MongoDB 7** | `127.0.0.1:27018` | Docker (`digilocker-mongo`) |

> **Port Note:** Docker MongoDB is mapped to host port **`27018`** (`MONGO_PORT=27018` in `.env` / `backend/.env`) so it avoids colliding with any native MongoDB installation running on `27017`.

---

## Prerequisites

Install the following tools before setting up the repository:

| Tool | Required Version | Purpose & Installation Notes |
| :--- | :--- | :--- |
| **Node.js & npm** | Node `>= 20.0.0`, npm `>= 10.0.0` | Runs all workspaces, Hardhat, Express, Vite, and `snarkjs`. Install from [nodejs.org](https://nodejs.org/). |
| **Docker & Docker Compose** | Docker Desktop (with Compose v2) | Runs local **MongoDB 7** (`27018`) and **Kubo IPFS** (`5001`/`8080`) containers. Ensure Docker Desktop is running before starting the project. |
| **Circom** | `>= 2.1.0` | Compiles the 5 `.circom` Zero-Knowledge Proof circuits to R1CS/WASM. Install prebuilt binary or build via Rust/Cargo (`cargo install --git https://github.com/iden3/circom.git --tag v2.1.6`), and place `circom` on `PATH` (or `~/.cargo/bin/circom.exe` on Windows). |
| **MetaMask** | Browser extension | Required in Chrome/Edge/Brave to link wallet identities, sign EIP-191 attestations, authorize issuers, and submit transactions on Ethereum. |

Verify your local toolchain before continuing:

```powershell
node -v
npm -v
docker --version
docker compose version
circom --version
```

---

## Installation & Project Setup

### Step 1: Clone the Repository & Install Dependencies

```powershell
git clone <your-repository-url>
cd "DigiLocker Using Blockchain"
npm install
```

Root `npm install` installs dependencies across all 4 npm workspaces (`frontend`, `backend`, `blockchain`, `zkp`).

### Step 2: Create Environment Files

Copy the 4 `.env.example` templates into local `.env` files (**never commit `.env` files**):

**Windows PowerShell:**

```powershell
Copy-Item .env.example .env
Copy-Item backend\.env.example backend\.env
Copy-Item blockchain\.env.example blockchain\.env
Copy-Item frontend\.env.example frontend\.env
```

**macOS / Linux (`bash` / `zsh`):**

```bash
cp .env.example .env
cp backend/.env.example backend/.env
cp blockchain/.env.example blockchain/.env
cp frontend/.env.example frontend/.env
```

### Step 3: Configure Required Environment Variables

Generate cryptographically strong 64-character hex secrets (run twice — once for `JWT_SECRET` and once for `MASTER_ENCRYPTION_KEY`):

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Review and update the created `.env` files as follows:

1. **Root [`.env.example`](.env.example) -> `.env` (Docker Compose & Ports):**
   - Set `MONGO_INITDB_ROOT_PASSWORD` to a local database password.
   - Keep `MONGO_PORT=27018`, `IPFS_API_PORT=5001`, `IPFS_GATEWAY_PORT=8080`, `BACKEND_PORT=5000`, `FRONTEND_PORT=5173`.
2. **Backend [`backend/.env.example`](backend/.env.example) -> `backend/.env`:**
   - `MONGO_URI`: Update the password inside `mongodb://digilocker_admin:<PASSWORD>@127.0.0.1:27018/digilocker_zkp?authSource=admin` so it **matches `MONGO_INITDB_ROOT_PASSWORD`** in root `.env`.
   - `JWT_SECRET`: Set to a random secret (`>= 32` characters, e.g. generated above).
   - `MASTER_ENCRYPTION_KEY`: Set to a random **64-character hex string** (`32` bytes for AES-256-GCM key wrapping — do not leave all zeros).
   - `ADMIN_EMAIL` & `ADMIN_PASSWORD`: Credentials seeded by `npm run seed:admin` for the initial Platform Administrator (`ADMIN`) login.
3. **Blockchain [`blockchain/.env.example`](blockchain/.env.example) -> `blockchain/.env`:**
   - Keep `LOCAL_RPC_URL=http://127.0.0.1:8545` for local Hardhat development (Sepolia variables are only needed for public testnet deployments).
4. **Frontend [`frontend/.env.example`](frontend/.env.example) -> `frontend/.env`:**
   - Keep `VITE_API_BASE_URL=http://localhost:5000/api/v1`, `VITE_CHAIN_ID=31337`, `VITE_NETWORK_NAME=localhost`. Never place secrets or private keys in `VITE_*` variables.

### Step 4: Compile ZKP Circuits & Sync Artifacts

Run the Groth16 circuit compilation, trusted setup, and artifact sync once (note: `npm run start:all` also runs this automatically if the compiled `.zkey` files are missing):

```powershell
npm run zkp:build
```

---

## Starting & Stopping the Project

### One-Command Start & Stop (Recommended)

Make sure **Docker Desktop** is running first, then launch the entire stack:

```powershell
npm run start:all
```

This single command automatically:
1. Starts **Docker MongoDB (`27018`)** and **Kubo IPFS (`5001`)** and waits until both are healthy.
2. Ensures ZKP `.wasm`, `_final.zkey`, and verification keys exist (`npm run zkp:build` if missing).
3. Starts the local **Hardhat RPC node (`8545`)** and logs output under `.runtime/`.
4. Deploys all 7 contracts (`IssuerRegistry`, `CredentialRegistry`, and 5 Groth16 verifiers), syncs ABIs/deployment addresses across workspaces, seeds **Hardhat Account `#1`** as an authorized institution issuer, and seeds the **Platform Admin (`ADMIN`)** account.
5. Starts the **Backend API (`5000`)** and **Frontend Vite server (`5173`)**.

Stop everything cleanly when done:

```powershell
# Stop tracked Node services and Docker containers (preserves database & IPFS data)
npm run stop:all

# Stop everything AND wipe MongoDB/IPFS Docker volumes for a clean slate
npm run stop:all:reset
```

<details>
<summary>Manual Step-by-Step Startup (Multi-Terminal Alternative)</summary>

1. Start MongoDB (`27018`) and Kubo IPFS (`5001`):
   ```powershell
   npm run infra:up
   ```
2. Build ZKP circuits & sync artifacts:
   ```powershell
   npm run zkp:build
   ```
3. Start the local Hardhat Ethereum node (Terminal 1):
   ```powershell
   npm run chain:node
   ```
4. Deploy contracts, seed Hardhat Account `#1` as an authorized institution issuer, and seed the Platform Administrator (`ADMIN`) account (Terminal 2):
   ```powershell
   npm run chain:deploy:local
   npm run chain:seed:local
   npm run seed:admin
   ```
5. Start Backend (`http://localhost:5000`) and Frontend (`http://localhost:5173`) (separate terminals):
   ```powershell
   npm run dev:backend
   npm run dev:frontend
   ```

</details>

Open **`http://localhost:5173`** in your browser once startup completes.

---

## MetaMask & Local Account Setup

### 1. Connect MetaMask to Hardhat Localhost (`31337`)

- **One-Click (In-App):** Sign in, open **Dashboard** or **Profile**, and click **Switch / Add Network** inside the **Ethereum Wallet Identity** card.
- **Manual Network Setup:** In MetaMask -> network dropdown -> **Add a custom network**, enter:
  - **Network Name:** `Hardhat Localhost (DigiLocker)`
  - **Default RPC URL:** `http://127.0.0.1:8545` *(use `127.0.0.1` instead of `localhost` on Windows)*
  - **Chain ID:** `31337`
  - **Currency Symbol:** `ETH`

### 2. Import Pre-Funded Hardhat Test Accounts

Run `npm run chain:node` (or check Hardhat startup output) to inspect the 20 local test accounts (each pre-funded with `10,000 ETH` on chain `31337`), then use **MetaMask -> Account Menu -> Add account -> Import account** with their private keys:

- **Account `#0` (`0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266`):** `IssuerRegistry` contract owner — link this wallet to your seeded **Platform Admin (`ADMIN`)** account (`ADMIN_EMAIL` / `ADMIN_PASSWORD` from `backend/.env`) to authorize institutions on-chain.
- **Account `#1` (`0x70997970C51812dc3A010C7d01b50e0d17dc79C8`):** Automatically seeded on-chain as **`National Institute of Technology`** by `chain:seed:local` — link this wallet to an **`ISSUER`** account.
- **Account `#2+` (e.g., `0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC`):** Available for **Citizen / Holder (`USER`)** wallets to anchor personal document hashes on-chain.

---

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

---

## Testing Instructions

Ensure Docker MongoDB (`27018`), Kubo IPFS (`5001`), and a local Hardhat node (`127.0.0.1:8545` with deployed contracts & seeded issuer `#1`, such as via `npm run start:all`) are running before executing integration tests:

- **ZKP circuits (9 Mocha tests across 5 circuits):** `npm run test:zkp`
- **Solidity smart contracts & 5 on-chain Groth16 verifiers (14 Mocha tests):** `npm run test:blockchain`
- **Backend unit & E2E integration tests (10 Jest suites / 24 tests):** `npm run test:backend`
- **Frontend utility tests & Vite production bundle:** `npm run test:frontend` and `npm --workspace=frontend run build`
- **Run all workspace test suites:** `npm test`

---

## Troubleshooting

- **Imported MetaMask account shows `0 ETH`:** Ensure MetaMask is switched to **Hardhat Localhost (`31337`)** using RPC URL `http://127.0.0.1:8545`, that `npm run start:all` (or `npm run chain:node`) is running, and that you imported one of Hardhat's 20 default accounts.
- **`Nonce too high` / RPC `-32603` after restarting Hardhat:** Restarting Hardhat resets on-chain nonces to `0`, while MetaMask caches previous nonces locally. In MetaMask, open **Settings -> Advanced -> Clear activity tab data** *(or **Clear activity and nonce data**)* and retry the transaction.
- **MetaMask `4902` (unrecognized chain) or `4100` (unauthorized method/account):** Click **Switch / Add Network** in the Wallet card or **Relink MetaMask Wallet** to authorize the active account on chain `31337`.
- **Docker startup errors (`docker compose up` failed):** Confirm **Docker Desktop** is open and running cleanly before executing `npm run start:all`.
- **Missing Circom binary during `npm run zkp:build`:** Confirm `circom --version` works in your terminal or install `circom >= 2.1.0` to `PATH` / `~/.cargo/bin/circom.exe`.

---

## Documentation Index

- [System Architecture](docs/architecture.md)
- [Database Schema](docs/database-schema.md)
- [Smart Contracts](docs/smart-contracts.md)
- [REST API Specification](docs/api-spec.md)
- [ZKP Circuit & Proof Design](docs/zkp-design.md)
- [Security Model](docs/security-model.md)
- [Demo & Viva Walkthrough](docs/demo-walkthrough.md)
