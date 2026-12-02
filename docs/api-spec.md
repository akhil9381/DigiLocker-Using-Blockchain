# REST API Specification

Base URL: `/api/v1`

All protected routes require `Authorization: Bearer <jwt>`. Request payloads and parameters pass through recursive NoSQL operator sanitization (`sanitizeRequest`).

## Health
- `GET /health` — Reports API status, MongoDB connection state, ZKP verification key readiness (all 5 circuits), and blockchain deployment config status.

## Authentication & Profile (`/auth`)
- `POST /auth/register` — Self-register as `USER`, `ISSUER` (requires `institutionName`; sets `issuerApprovalStatus: 'PENDING'`), or `VERIFIER` (optional `organizationName`). (`ADMIN` self-registration blocked with `400`.)
- `POST /auth/login` — Authenticate via email & password (`AUTH_LOGIN` / `AUTH_LOGIN_FAILED` audited).
- `GET /auth/me` — Retrieve authenticated profile.
- `PATCH /auth/profile` — Update `fullName`, `phone`, `bio`, `organizationName`, and (for `ISSUER`) `institutionName` / `institutionRegistrationId`.
- `POST /auth/change-password` — Verify `currentPassword` and update `newPassword` (`12` bcrypt rounds).
- `POST /auth/wallet/challenge` — Generate single-use `walletNonce` signing message.
- `POST /auth/wallet` — Verify ECDSA signature (`ethers.verifyMessage`) and bind Ethereum address uniquely.

## Encrypted Document Vault (`/documents` — `USER`)
- `POST /documents` — Upload & AES-256-GCM encrypt document (`IDENTITY`, `EDUCATION`, `EMPLOYMENT`, `FINANCIAL`, `MEDICAL`, `LEGAL`, `OTHER`), pin ciphertext to IPFS, store SHA-256 hash.
- `GET /documents` — Paginated list with `category`, `source` (`HOLDER_UPLOADED` | `ISSUER_ISSUED`), `search`, `includeArchived`, and `sortBy` (`newest`, `oldest`, `title_asc`, `title_desc`, `size_desc`, `size_asc`).
- `GET /documents/:id` — Metadata + precomputed `documentHashBytes32` & `ownerHashBytes32` for anchoring.
- `GET /documents/:id/preview` — Decrypt, verify constant-time SHA-256, stream inline (`Content-Disposition: inline`).
- `GET /documents/:id/download` — Decrypt, verify SHA-256, download (`Content-Disposition: attachment`).
- `POST /documents/:id/anchor` — Verify mined `DocumentHashAnchored` transaction receipt and mark `anchoredOnChain: true`.
- `GET /documents/:id/verify-integrity` — Fetch ciphertext from IPFS, decrypt, verify SHA-256, and cross-check `CredentialRegistry.verifyDocumentHash`.
- `GET /documents/:id/history` — Document & consent-access audit timeline.
- `DELETE /documents/:id` — Mark `ARCHIVED` and unpin CID from local IPFS.

## Credentials, Bulk Issuance, Attachments & QR (`/credentials`)
- `GET /credentials/blockchain-config` — Contract addresses & ABIs (`IssuerRegistry`, `CredentialRegistry`, all 5 verifiers).
- `GET /credentials/issuer-status` (`ISSUER`) — DB approval state + live `IssuerRegistry` status.
- `GET /credentials/students` (`ISSUER`) — Search active `USER` accounts by name or email.
- `GET /credentials/analytics` (`ISSUER`) — Counts of total, active, revoked, expired credentials & breakdown by type.
- `POST /credentials/prepare` (`ISSUER`) — Validate issuer authorization, generate blinding salt, Poseidon commitment (`Poseidon(3)` or `Poseidon(5)`), `zkpInputs`, and canonical `signatureMessage`.
- `POST /credentials/bulk/prepare` (`ISSUER`) — Prepare up to 50 credential commitments & salts.
- `POST /credentials` (`ISSUER`) — Verify `CredentialIssued` tx + optional `issuerSignature` (`ethers.verifyMessage`), generate unique 32-hex `verificationRef`, persist encrypted claims, notify citizen.
- `POST /credentials/bulk` (`ISSUER`) — Verify single `issueCredentialsBatch` tx receipt and persist up to 50 credentials in batch.
- `POST /credentials/:id/attachment` (`ISSUER`) & `GET /credentials/:id/attachment` (`USER` / `ISSUER`) — AES-256-GCM encrypted certificate PDF/image attachment on IPFS.
- `GET /credentials` (`USER`, `ISSUER`, `ADMIN`) — Role-scoped list.
- `GET /credentials/:id` (`USER` / `ISSUER`) — Decrypt claims + `zkpInputs` + `issuerSignature` status + live on-chain status.
- `GET /credentials/verify/:commitment` & `GET /credentials/:id/status` — Non-PII on-chain status + issuer signature verification.
- `GET /credentials/qr/:ref` (Authenticated) — Look up credential by opaque QR reference token, check live blockchain status + revocation + issuer signature validity, log `QR_CREDENTIAL_VERIFIED`, return **zero PII**.
- `PATCH /credentials/:id/revoke` (`ISSUER`) — Verify `CredentialRevoked` tx, update DB, notify holder.

## Zero-Knowledge Proofs (`/zkp`)
- `GET /zkp/circuits` — List all 5 Groth16 circuits & verification key readiness.
- `POST /zkp/challenge` (`VERIFIER`, `ADMIN`) — Generate random anti-replay `verifierNonce`.
- `POST /zkp/verify` (`VERIFIER`, `USER`, `ADMIN`) — Verify proof off-chain (`snarkjs`), check on-chain `CredentialRegistry` active/revoked state, optionally invoke on-chain `Groth16Verifier.verifyProof(...)`, and persist `VerificationLog`.
- `GET /zkp/history` — Role-scoped `VerificationLog` history.
- `GET /zkp/reports/:id` — Generate structured non-PII verification compliance report with live on-chain status & issuer signature status.

## Issuer-Based Document Requests & Issuance (`/document-requests`)
- `GET /document-requests/issuers` (`USER`, `ADMIN`) — Discover active, on-chain authorized institution issuers (filterable by `search`, `documentType`, `institutionType`).
- `GET /document-requests/stats` (`USER`, `ISSUER`) — Role-scoped counts across all 7 request statuses (`PENDING`, `UNDER_REVIEW`, `ADDITIONAL_INFO_REQUIRED`, `APPROVED`, `REJECTED`, `ISSUED`, `CANCELLED`).
- `POST /document-requests` (`USER`) — Submit dynamic document request with AES-256-GCM encrypted identification & supporting details, HMAC lookup hashes, and raw 12-digit Aadhaar rejection. Fires `DOC_REQUEST_SUBMITTED` and `DOC_REQUEST_RECEIVED`.
- `GET /document-requests` (`USER`, `ISSUER`) — Role-scoped paginated list supporting status/type/category filters and search by `requestId` or exact Student ID / Roll No / Registration No HMAC lookup.
- `GET /document-requests/:id` (`USER`, `ISSUER`) — Retrieve full decrypted request details, assigned officer, verification checklist, and status history.
- `PATCH /document-requests/:id/cancel` (`USER`) — Holder cancels `PENDING` or `ADDITIONAL_INFO_REQUIRED` request and notifies issuer (`DOC_REQUEST_CANCELLED`).
- `PATCH /document-requests/:id/respond` (`USER`) — Holder updates details & responds to `ADDITIONAL_INFO_REQUIRED`, returning status to `UNDER_REVIEW` and notifying issuer (`DOC_REQUEST_INFO_SUBMITTED`).
- `PATCH /document-requests/:id/assign` (`ISSUER`) — Assign request to authorized institution officer (`name`, `email`, `roleTitle`).
- `PATCH /document-requests/:id/review` (`ISSUER`) — Transition request to `UNDER_REVIEW`, `ADDITIONAL_INFO_REQUIRED`, `APPROVED` (enforces manual `recordsChecked` + `identityConfirmed` checklist), or `REJECTED`; notifies holder.
- `POST /document-requests/:id/prepare-issuance` (`ISSUER`) — Validate `APPROVED` request + on-chain authorization, bind strictly to holder account, and prepare Poseidon commitment + EIP-191 `signatureMessage`.
- `POST /document-requests/:id/finalize-issuance` (`ISSUER`) — Optional multipart certificate `file` (auto-generates signed official PDF if omitted); verifies required EIP-191 signature + mined `CredentialIssued` tx, encrypts PDF with AES-256-GCM for IPFS, creates `ISSUER_ISSUED` Document + Credential, marks request `ISSUED`, and notifies holder (`DOC_REQUEST_ISSUED`).

## Consent Sharing & Verification Requests (`/consents`, `/verification-requests`, `/notifications`)
- `POST /consents` (`USER`), `GET /consents`, `DELETE /consents/:id` (`USER`), `GET /consents/:id/document` (`VERIFIER`), `GET /consents/:id/credential` (`VERIFIER`)
- `POST /verification-requests` (`VERIFIER`) — Create targeted request (`DOCUMENT`, `CREDENTIAL`, `ZKP_AGE`, `ZKP_GRADUATION_YEAR`, `ZKP_CGPA`, `ZKP_DEGREE`) with automatic `verifierNonce` for ZKP requests and `VERIFICATION_REQUEST` notification.
- `GET /verification-requests` (`USER`, `VERIFIER`, `ADMIN`) — Auto-expires overdue requests and lists scoped requests.
- `POST /verification-requests/:id/approve` (`USER`) — Approve with Consent grant or verifier-nonce-bound Groth16 ZKP proof (validates ownership, nonce, threshold, and on-chain status).
- `POST /verification-requests/:id/reject` (`USER`) — Decline request with reason and notify verifier.
- `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all` — In-app notification inbox & unread counts.

## Platform Administration (`/admin` — `ADMIN` only)
- `GET /admin/analytics` — Users by role, issuer approval metrics, document anchoring stats, credential stats, ZKP counts, 24h failure count.
- `GET /admin/users`, `PATCH /admin/users/:id/status` — Filter users and activate/deactivate accounts.
- `GET /admin/issuers`, `PATCH /admin/issuers/:id/approval` — List issuers with live `IssuerRegistry.sol` state; approve/reject in DB + notify issuer.
- `GET /admin/credentials` — Platform credential monitor.
- `GET /admin/transactions` — Blockchain `txHash` feed across all actors.
- `GET /admin/suspicious-activity` — Audit trail filtered to `status: 'FAILURE'`.
- `GET /admin/system-config` — Live Blockchain RPC, IPFS, ZKP circuit, and security config status (never exposes secrets).

## Audit & Verification History (`/audit`)
- `GET /audit/logs` (caller-scoped), `GET /audit/verifications` (role-scoped), `GET /audit/platform` (`ADMIN`).
