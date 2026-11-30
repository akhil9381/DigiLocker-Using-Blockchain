// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface ICredentialRegistry {
    enum CredentialState {
        NOT_FOUND,
        ACTIVE,
        REVOKED,
        EXPIRED,
        ISSUER_SUSPENDED
    }

    struct CredentialRecord {
        bytes32 commitment;
        bytes32 subjectHash;
        bytes32 schemaHash;
        address issuer;
        uint64 issuedAt;
        uint64 expiresAt;
        bool revoked;
        uint64 revokedAt;
        string revocationReason;
    }

    struct DocumentAnchor {
        bytes32 documentHash;
        bytes32 ownerHash;
        address anchoredBy;
        uint64 anchoredAt;
    }

    function issueCredential(
        bytes32 commitment,
        bytes32 subjectHash,
        bytes32 schemaHash,
        uint64 expiresAt
    ) external;

    function registerCredential(
        bytes32 commitment,
        bytes32 subjectHash,
        bytes32 schemaHash,
        uint64 expiresAt
    ) external;

    function issueCredentialsBatch(
        bytes32[] calldata commitments,
        bytes32[] calldata subjectHashes,
        bytes32[] calldata schemaHashes,
        uint64[] calldata expiresAts
    ) external;

    function revokeCredential(bytes32 commitment, string calldata reason) external;

    function getCredential(bytes32 commitment) external view returns (CredentialRecord memory);

    function isCredentialActive(bytes32 commitment) external view returns (bool);

    function verifyCredential(
        bytes32 commitment
    ) external view returns (bool valid, address issuer, uint64 issuedAt);

    function getCredentialStatus(
        bytes32 commitment
    )
        external
        view
        returns (
            CredentialState state,
            address issuer,
            uint64 issuedAt,
            uint64 expiresAt,
            uint64 revokedAt
        );

    function verifyCredentialStatus(
        bytes32 commitment
    )
        external
        view
        returns (
            bool exists,
            bool active,
            bool revoked,
            bool expired,
            address issuer,
            uint64 issuedAt,
            uint64 expiresAt
        );

    function registerDocumentHash(bytes32 documentHash, bytes32 ownerHash) external;

    function verifyDocumentHash(
        bytes32 documentHash
    )
        external
        view
        returns (bool exists, bytes32 ownerHash, address anchoredBy, uint64 anchoredAt);
}
