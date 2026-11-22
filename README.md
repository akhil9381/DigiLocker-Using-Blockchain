# Blockchain-Based DigiLocker with ZKP Verification

A privacy-preserving digital document locker and credential verification platform combining Ethereum smart contracts, IPFS encrypted storage, MongoDB, and Zero-Knowledge Proofs (Circom + snarkjs).

## Workspaces

- `frontend/` — React + Vite + Tailwind CSS SPA (browser-side ZKP proving & MetaMask integration)
- `backend/` — Node.js + Express REST API (AES-256-GCM encryption, IPFS, RBAC, ZKP & chain verification)
- `blockchain/` — Solidity smart contracts, Hardhat configuration, deployment scripts, and tests
- `zkp/` — Circom circuits, witness input builders, Groth16 prover/verifier, and setup scripts
- `scripts/` — Cross-module artifact synchronization (`sync-artifacts.js`)
- `docs/` — Architecture, API spec, ZKP design, security model, and demo walkthrough

## Prerequisites

- **Node.js** `>= 20.0.0` and **npm** `>= 10.0.0`
- **Docker** & **Docker Compose** (for MongoDB and local Kubo IPFS)
- **Circom** (`>= 2.1.0`) installed on `PATH` for compiling ZKP circuits

## Quick Start

1. Copy environment templates (`cp .env.example .env` at root and inside `backend/`, `blockchain/`, and `frontend/`). Never commit `.env` files.
2. Install workspace dependencies:
   ```bash
   npm install
   ```
3. Start local MongoDB and IPFS:
   ```bash
   npm run infra:up
   ```
4. Compile ZKP circuits, run trusted setup, and sync verifier/artifacts:
   ```bash
   npm run zkp:build
   ```
5. Start a local Hardhat node and deploy contracts:
   ```bash
   npm run chain:node
   npm run chain:deploy:local
   npm run chain:seed:local
   ```
6. Start backend and frontend development servers:
   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```
