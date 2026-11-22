# Demo Walkthrough (Evaluation & Viva Script)

1. **Infrastructure Startup:** Run `npm run infra:up`, start Hardhat node (`npm run chain:node`), deploy & seed issuer (`npm run chain:deploy:local && npm run chain:seed:local`), and launch backend + frontend.
2. **Document Vault (User):** Log in as `USER`, upload a PDF identity document, inspect the generated IPFS CID and MongoDB metadata (showing encrypted ciphertext on IPFS), and download the decrypted original.
3. **Credential Issuance (Issuer):** Log in as `ISSUER`, connect MetaMask, issue an Age/Degree credential, and observe the `CredentialIssued` transaction on-chain.
4. **Privacy-Preserving Verification (User -> Verifier):** Log in as `USER`, generate an `Age >= 18` ZKP locally in the browser, submit `{ proof, publicSignals }` to `VERIFIER`, and confirm `Valid` status without revealing DOB.
5. **Instant Revocation:** Issuer revokes the credential on-chain; re-running verification with the same proof immediately returns `Rejected (Revoked)`.
6. **Consent & Audit Trail:** Review `AuditLogsPage` showing every upload, issuance, consent grant, verification verdict, and linked blockchain `txHash`.
