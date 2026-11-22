# System Architecture

## Overview

The platform separates trust anchors, private off-chain computation, encrypted decentralized storage, and web API orchestration across four workspaces:

- **Frontend (`frontend/`):** Role-based React UI (`USER`, `ISSUER`, `VERIFIER`), MetaMask transaction signing via `ethers.js`, and local browser ZKP proving via `snarkjs`.
- **Backend (`backend/`):** Express REST API handling JWT authentication, RBAC, AES-256-GCM envelope encryption, IPFS pinning, MongoDB metadata/consent/audit persistence, and ZKP/on-chain cross-checks.
- **Blockchain (`blockchain/`):** Solidity contracts (`IssuerRegistry.sol`, `CredentialRegistry.sol`, `Groth16Verifier.sol`) storing only issuer allowlists, credential commitment hashes, and revocation states.
- **ZKP (`zkp/`):** Circom circuits and `snarkjs` scripts generating Groth16 proving/verifying keys and Solidity verifiers.

## Trust Boundaries

1. **Plaintext Documents:** Encrypted inside `crypto.service.js` before leaving the backend; IPFS stores only ciphertext.
2. **Private Credential Attributes:** Remain in the holder's browser during ZKP generation; verifiers receive only `{ proof, publicSignals }`.
3. **On-Chain State:** Contains no PII—only `bytes32` commitments, issuer addresses, timestamps, and revocation flags.
