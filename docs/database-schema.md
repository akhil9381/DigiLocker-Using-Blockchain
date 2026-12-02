# MongoDB Database Schema Documentation

All collections reside in database `digilocker_zkp` (Docker MongoDB mapped to host port `27018`). Mongoose `toJSON` transforms map `_id` to `id` and strip internal secrets (`passwordHash`, `walletNonce`, wrapped `encryption` keys, `encryptedClaims`).

## 1. `users` (`User`)
- **Fields:**
  - `fullName` (String, required)
  - `email` (String, unique lowercase index)
  - `passwordHash` (String, bcrypt cost 12, `select: false`)
  - `role` (`'USER' | 'ISSUER' | 'VERIFIER' | 'ADMIN'`, indexed)
  - `walletAddress` (String, lowercase, unique sparse index)
  - `walletNonce` (String, `select: false`)
  - `institutionName`, `institutionRegistrationId`, `institutionType`, `authorizedDocumentTypes` (`[String]`), `authorizedPersonnel` (`[{ name, email, roleTitle, active }]`) (Issuer metadata)
  - `organizationName` (Verifier/organization name)
  - `phone`, `bio` (Optional profile details)
  - `issuerApprovalStatus` (`'PENDING' | 'APPROVED' | 'REJECTED' | 'NOT_APPLICABLE'`, indexed)
  - `approvedBy` (ObjectId ref `User`), `approvedAt` (Date), `approvalNote` (String)
  - `isActive` (Boolean), `lastLoginAt` (Date), `createdAt`, `updatedAt`

## 2. `documents` (`Document`)
- **Fields:**
  - `ownerId` (ObjectId ref `User`, indexed)
  - `title`, `description`, `originalFilename`, `mimeType`, `fileSize`, `encryptedSize`
  - `category` (`'IDENTITY' | 'EDUCATION' | 'EMPLOYMENT' | 'FINANCIAL' | 'MEDICAL' | 'LEGAL' | 'OTHER'`, indexed)
  - `fileHash` (64-hex SHA-256 of plaintext, indexed)
  - `ipfsCid` (String CID of ciphertext blob, indexed)
  - `encryption` (`{ algorithm, iv, authTag, wrappedDek, keyIv, keyAuthTag }`, `select: false`)
  - `anchoredOnChain` (Boolean, indexed), `anchorTxHash` (String), `anchoredAt` (Date)
  - `status` (`'ACTIVE' | 'ARCHIVED'`, indexed), `archivedAt` (Date)
  - `source` (`'HOLDER_UPLOADED' | 'ISSUER_ISSUED'`, default `'HOLDER_UPLOADED'`, indexed)
  - `issuerId` (ObjectId ref `User`), `issuerName` (String), `credentialId` (ObjectId ref `Credential`), `documentRequestId` (ObjectId ref `DocumentRequest`)
- **Indexes:** `{ ownerId: 1, status: 1, createdAt: -1 }`, `{ ownerId: 1, source: 1, status: 1, createdAt: -1 }`

## 3. `credentials` (`Credential`)
- **Fields:**
  - `issuerId` (ObjectId ref `User`, indexed), `subjectId` (ObjectId ref `User`, indexed)
  - `issuerWallet`, `issuerName`
  - `credentialType` (`'AGE_VERIFICATION' | 'DEGREE_CERTIFICATE' | 'MARKSHEET' | 'ENROLLMENT_CERTIFICATE' | 'IDENTITY_CARD' | 'EMPLOYMENT_PROOF' | 'RESIDENCY_PROOF'`, indexed)
  - `title`
  - `commitment` (32-byte hex `Poseidon` hash, unique)
  - `subjectHash` (`keccak256(subjectId)`), `schemaHash` (`keccak256(credentialType)`)
  - `encryptedClaims` (`{ ciphertext, encryption }`, `select: false`)
  - `verificationRef` (32-hex opaque QR reference token, unique sparse)
  - `issuerSignature` (EIP-191 ECDSA hex signature), `signaturePayload` (canonical non-PII string)
  - `attachmentIpfsCid`, `attachmentFilename`, `attachmentMimeType`, `attachmentFileHash`, `attachmentEncryption` (`select: false`)
  - `issuanceTxHash` (indexed — non-unique to support batch transactions), `revocationTxHash`, `revocationReason`
  - `status` (`'ACTIVE' | 'REVOKED' | 'EXPIRED'`, indexed), `issuedAt`, `expiresAt`, `revokedAt`
  - `linkedDocumentId` (ObjectId ref `Document`), `documentRequestId` (ObjectId ref `DocumentRequest`, partial unique index on `ObjectId`)
- **Indexes:** `{ subjectId: 1, status: 1, createdAt: -1 }`, `{ issuerId: 1, status: 1, createdAt: -1 }`

## 4. `consentshares` (`ConsentShare`)
- **Fields:**
  - `ownerId` (ObjectId ref `User`, indexed), `verifierId` (ObjectId ref `User`, indexed)
  - `resourceType` (`'DOCUMENT' | 'CREDENTIAL'`, indexed)
  - `documentId` (ObjectId ref `Document`), `credentialId` (ObjectId ref `Credential`)
  - `allowedAttributes` (`[String]`, explicitly forbids `'salt'`)
  - `purpose`, `shareToken` (unique 48-hex), `status` (`'ACTIVE' | 'REVOKED' | 'EXPIRED'`, indexed)
  - `expiresAt` (Date, indexed), `revokedAt`, `maxAccessCount`, `accessCount`, `lastAccessedAt`

## 5. `verificationrequests` (`VerificationRequest`)
- **Fields:**
  - `verifierId` (ObjectId ref `User`, indexed), `userId` (ObjectId ref `User`, indexed)
  - `requestedType` (`'DOCUMENT' | 'CREDENTIAL' | 'ZKP_AGE' | 'ZKP_GRADUATION_YEAR' | 'ZKP_CGPA' | 'ZKP_DEGREE'`, indexed)
  - `credentialType`, `requestedAttributes`, `zkpParameters` (`{ minAge, minGraduationYear, minCgpa }`)
  - `purpose`, `verifierNonce` (unique per ZKP request), `status` (`'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED'`, indexed)
  - `responseConsentId` (ObjectId ref `ConsentShare`), `responseVerificationLogId` (ObjectId ref `VerificationLog`)
  - `rejectionReason`, `respondedAt`, `expiresAt` (Date, indexed)

## 6. `verificationlogs` (`VerificationLog`)
- **Fields:**
  - `verifierId` (ObjectId ref `User`, indexed)
  - `circuitName` (`'ageVerification' | 'graduationYearVerification' | 'cgpaVerification' | 'degreeVerification' | 'credentialValidity'`, indexed)
  - `credentialCommitment` (32-byte hex, indexed), `credentialId` (ObjectId ref `Credential`, indexed)
  - `proofHash`, `publicSignals` (`[String]`), `claimSummary` (Mixed)
  - `zkpValid`, `onChainExists`, `onChainActive`, `onChainProofVerified`
  - `verdict` (`'VALID' | 'INVALID_PROOF' | 'NOT_FOUND_ON_CHAIN' | 'REVOKED_ON_CHAIN' | 'EXPIRED_ON_CHAIN' | 'INVALID_PUBLIC_SIGNALS'`, indexed), `reason`

## 7. `notifications` (`Notification`)
- **Fields:**
  - `recipientId` (ObjectId ref `User`, indexed)
  - `type` (`'VERIFICATION_REQUEST' | 'REQUEST_APPROVED' | 'REQUEST_REJECTED' | 'DOC_REQUEST_SUBMITTED' | 'DOC_REQUEST_RECEIVED' | 'DOC_REQUEST_UNDER_REVIEW' | 'DOC_REQUEST_INFO_REQUIRED' | 'DOC_REQUEST_INFO_SUBMITTED' | 'DOC_REQUEST_APPROVED' | 'DOC_REQUEST_REJECTED' | 'DOC_REQUEST_ISSUED' | 'DOC_REQUEST_CANCELLED' | 'CONSENT_GRANTED' | 'CONSENT_REVOKED' | 'CREDENTIAL_ISSUED' | 'CREDENTIAL_REVOKED' | 'ISSUER_APPROVED' | 'ISSUER_REJECTED' | 'SYSTEM'`)
  - `title`, `message`, `resourceType`, `resourceId`, `read` (Boolean, indexed), `readAt`
- **Indexes:** `{ recipientId: 1, read: 1, createdAt: -1 }`

## 8. `auditlogs` (`AuditLog`)
- **Fields:**
  - `actorId` (ObjectId ref `User`, indexed), `actorEmail`, `actorRole`
  - `action` (indexed), `resourceType`, `resourceId`, `status` (`'SUCCESS' | 'FAILURE'`, indexed)
  - `metadata` (Mixed), `txHash` (indexed/nullable), `ipAddress`, `userAgent`, `createdAt`

## 9. `documentrequests` (`DocumentRequest`)
- **Fields:**
  - `requestId` (`DOCREQ-YYYY-XXXXXXXX`, unique uppercase)
  - `holderId` (ObjectId ref `User`, indexed), `issuerId` (ObjectId ref `User`, indexed)
  - `documentCategory`, `documentType` (indexed), `description`
  - `encryptedDetails` (`{ ciphertext, encryption }`, `select: false` — AES-256-GCM encrypted `identificationDetails` & `supportingInformation` with `requestId` AAD)
  - `primaryIdentifierMasked` (String), `lookupHashes` (`[String]`, `select: false` — HMAC-SHA256 digests for indexed search without plaintext PII)
  - `status` (`'PENDING' | 'UNDER_REVIEW' | 'ADDITIONAL_INFO_REQUIRED' | 'APPROVED' | 'REJECTED' | 'ISSUED' | 'CANCELLED'`, indexed)
  - `issuerRemarks`, `additionalInfoRequested`, `holderResponseNote`
  - `assignedPersonnel` (`{ name, email, roleTitle, assignedAt }`)
  - `verificationChecklist` (`{ recordsChecked, identityConfirmed, verifiedBy, verifiedAt, notes }`)
  - `statusHistory` (`[{ status, changedBy, changedByRole, remark, timestamp }]`)
  - `issuedCredentialId` (ObjectId ref `Credential`), `issuedDocumentId` (ObjectId ref `Document`)
  - `reviewedAt`, `issuedAt`, `cancelledAt`, `createdAt`, `updatedAt`
- **Indexes:** `{ holderId: 1, status: 1, createdAt: -1 }`, `{ issuerId: 1, status: 1, createdAt: -1 }`, `{ issuerId: 1, documentType: 1, status: 1 }`, `{ lookupHashes: 1 }`
