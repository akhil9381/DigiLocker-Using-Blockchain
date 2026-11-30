# Demo Walkthrough (Evaluation & Viva Script)

## 1. Local Startup (Windows / Docker)
1. Start Docker MongoDB (`27018`) and Kubo IPFS (`5001` / `8080`):
   ```powershell
   npm run infra:up
   ```
2. Start local Hardhat node in Terminal 1:
   ```powershell
   npm run chain:node
   ```
3. In Terminal 2, deploy all 7 contracts (`IssuerRegistry`, `CredentialRegistry`, and all 5 Groth16 verifiers), sync artifacts, seed Issuer Account `#1`, and seed Platform Admin:
   ```powershell
   npm run chain:deploy:local
   npm run chain:seed:local
   npm run seed:admin
   ```
4. Launch backend (`http://localhost:5000`) and frontend (`http://localhost:5173`):
   ```powershell
   npm run dev:backend
   npm run dev:frontend
   ```
5. In MetaMask, add local network `http://127.0.0.1:8545` (Chain ID `31337`) and import Hardhat Account `#0` (Platform Admin owner of `IssuerRegistry.sol`) and Account `#1` (Authorized Institution Issuer).
   > **Note (after restarting Hardhat):** Restarting `npm run start:all` or `npm run chain:node` resets all account nonces on chain `31337` back to `0`. If MetaMask fails with `Nonce too high` (`-32603`), open **MetaMask -> Settings -> Advanced -> Clear activity tab data** (or **Clear activity and nonce data**) and retry.

## 2. End-to-End Portal Demonstration Flow
1. **Admin Governance (`ADMIN`):**
   - Sign in with the seeded Admin account (`admin@digilocker.local`) -> view **Admin Console** analytics & infrastructure health, open **Issuer Approvals**, and authorize pending issuers on `IssuerRegistry.sol` with one MetaMask click.
2. **Encrypted Vault, Preview & On-Chain Document Anchoring (`USER`):**
   - Register/sign in as a Citizen (`USER`), upload a document under **Documents**, preview it inline, click **Anchor** (`registerDocumentHash` on Ethereum), and run **Integrity** verification.
3. **Signed Academic Credential & Bulk Issuance (`ISSUER`):**
   - Sign in as `ISSUER` (MetaMask Account `#1`), search for the student, issue a `DEGREE_CERTIFICATE` (Poseidon(5)) with EIP-191 issuer signature and optional encrypted PDF attachment, or demonstrate **Bulk Issue CSV** via `issueCredentialsBatch(...)`.
4. **All 4 Mandatory ZKP Use Cases (`USER` -> `VERIFIER`):**
   - As `USER`, generate Groth16 proofs in-browser without revealing private attributes for:
     - **Age >= 18** (`ageVerification`)
     - **Graduation Year >= 2023** (`graduationYearVerification`)
     - **CGPA >= 8.0** (`cgpaVerification`)
     - **Valid Degree Possession** (`degreeVerification`)
   - Verify via **Verify ZKP** (with on-chain `Groth16Verifier.verifyProof`) and export the JSON compliance report.
5. **Verification Requests, Notifications & Consent Sharing (`VERIFIER` <-> `USER`):**
   - Verifier creates a `ZKP_CGPA` verification request -> Citizen sees real-time Notification badge -> Citizen approves right from **Requests** by generating a nonce-bound Groth16 proof in the browser.
6. **QR-Based Verification (`USER` -> `VERIFIER`):**
   - Citizen opens **QR Code** on any credential and downloads the QR PNG -> Verifier opens **QR Scanner**, scans webcam or uploads the PNG -> displays on-chain authenticity, ECDSA signature validity, and revocation status with zero PII.
7. **Instant Revocation & Monitoring (`ISSUER` -> `ADMIN`):**
   - Revoke a credential on-chain -> repeat QR scan and ZKP verify immediately show `REVOKED_ON_CHAIN`; review all txHashes and failure alerts inside **Admin -> Monitoring**.
