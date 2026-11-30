// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IIssuerRegistry} from "./interfaces/IIssuerRegistry.sol";
import {ICredentialRegistry} from "./interfaces/ICredentialRegistry.sol";

/**
 * @title CredentialRegistry
 * @notice Anchors cryptographic credential commitments, document integrity hashes, and revocation states on-chain without PII.
 */
contract CredentialRegistry is ICredentialRegistry {
    uint256 public constant MAX_BATCH_SIZE = 50;

    IIssuerRegistry public immutable issuerRegistry;
    mapping(bytes32 => CredentialRecord) private _credentials;
    mapping(bytes32 => DocumentAnchor) private _documentAnchors;

    error ZeroAddress();
    error UnauthorizedIssuer(address caller);
    error InvalidHash();
    error CredentialAlreadyExists(bytes32 commitment);
    error InvalidExpiry(uint64 expiresAt);
    error CredentialNotFound(bytes32 commitment);
    error NotCredentialIssuer(address caller, address issuer);
    error CredentialAlreadyRevoked(bytes32 commitment);
    error EmptyBatch();
    error BatchTooLarge(uint256 size);
    error ArrayLengthMismatch();
    error DocumentAlreadyAnchored(bytes32 documentHash);

    event CredentialIssued(
        bytes32 indexed commitment,
        address indexed issuer,
        bytes32 indexed subjectHash,
        bytes32 schemaHash,
        uint64 issuedAt,
        uint64 expiresAt
    );

    event BatchCredentialsIssued(address indexed issuer, uint256 count, uint64 timestamp);

    event CredentialRevoked(
        bytes32 indexed commitment,
        address indexed issuer,
        uint64 revokedAt,
        string reason
    );

    event DocumentHashAnchored(
        bytes32 indexed documentHash,
        bytes32 indexed ownerHash,
        address indexed anchoredBy,
        uint64 anchoredAt
    );

    constructor(address issuerRegistryAddress) {
        if (issuerRegistryAddress == address(0)) revert ZeroAddress();
        issuerRegistry = IIssuerRegistry(issuerRegistryAddress);
    }

    function issueCredential(
        bytes32 commitment,
        bytes32 subjectHash,
        bytes32 schemaHash,
        uint64 expiresAt
    ) external override {
        if (!issuerRegistry.isAuthorizedIssuer(msg.sender)) {
            revert UnauthorizedIssuer(msg.sender);
        }
        _issueCredential(commitment, subjectHash, schemaHash, expiresAt);
    }

    function registerCredential(
        bytes32 commitment,
        bytes32 subjectHash,
        bytes32 schemaHash,
        uint64 expiresAt
    ) external override {
        if (!issuerRegistry.isAuthorizedIssuer(msg.sender)) {
            revert UnauthorizedIssuer(msg.sender);
        }
        _issueCredential(commitment, subjectHash, schemaHash, expiresAt);
    }

    function issueCredentialsBatch(
        bytes32[] calldata commitments,
        bytes32[] calldata subjectHashes,
        bytes32[] calldata schemaHashes,
        uint64[] calldata expiresAts
    ) external override {
        if (!issuerRegistry.isAuthorizedIssuer(msg.sender)) {
            revert UnauthorizedIssuer(msg.sender);
        }
        uint256 len = commitments.length;
        if (len == 0) revert EmptyBatch();
        if (len > MAX_BATCH_SIZE) revert BatchTooLarge(len);
        if (
            subjectHashes.length != len ||
            schemaHashes.length != len ||
            expiresAts.length != len
        ) {
            revert ArrayLengthMismatch();
        }

        for (uint256 i = 0; i < len; ) {
            _issueCredential(commitments[i], subjectHashes[i], schemaHashes[i], expiresAts[i]);
            unchecked {
                ++i;
            }
        }

        emit BatchCredentialsIssued(msg.sender, len, uint64(block.timestamp));
    }

    function revokeCredential(bytes32 commitment, string calldata reason) external override {
        CredentialRecord storage record = _credentials[commitment];
        if (record.issuedAt == 0) revert CredentialNotFound(commitment);
        if (record.issuer != msg.sender) revert NotCredentialIssuer(msg.sender, record.issuer);
        if (record.revoked) revert CredentialAlreadyRevoked(commitment);

        uint64 revokedAt = uint64(block.timestamp);
        record.revoked = true;
        record.revokedAt = revokedAt;
        record.revocationReason = reason;

        emit CredentialRevoked(commitment, msg.sender, revokedAt, reason);
    }

    function getCredential(
        bytes32 commitment
    ) external view override returns (CredentialRecord memory) {
        CredentialRecord memory record = _credentials[commitment];
        if (record.issuedAt == 0) revert CredentialNotFound(commitment);
        return record;
    }

    function isCredentialActive(bytes32 commitment) external view override returns (bool) {
        (, bool active, , , , , ) = verifyCredentialStatus(commitment);
        return active;
    }

    function verifyCredential(
        bytes32 commitment
    ) external view override returns (bool valid, address issuer, uint64 issuedAt) {
        (, bool active, , , address credIssuer, uint64 credIssuedAt, ) = verifyCredentialStatus(
            commitment
        );
        return (active, credIssuer, credIssuedAt);
    }

    function getCredentialStatus(
        bytes32 commitment
    )
        external
        view
        override
        returns (
            CredentialState state,
            address issuer,
            uint64 issuedAt,
            uint64 expiresAt,
            uint64 revokedAt
        )
    {
        CredentialRecord memory record = _credentials[commitment];
        if (record.issuedAt == 0) {
            return (CredentialState.NOT_FOUND, address(0), 0, 0, 0);
        }

        issuer = record.issuer;
        issuedAt = record.issuedAt;
        expiresAt = record.expiresAt;
        revokedAt = record.revokedAt;

        if (record.revoked) {
            state = CredentialState.REVOKED;
        } else if (record.expiresAt != 0 && block.timestamp >= record.expiresAt) {
            state = CredentialState.EXPIRED;
        } else if (!issuerRegistry.isAuthorizedIssuer(record.issuer)) {
            state = CredentialState.ISSUER_SUSPENDED;
        } else {
            state = CredentialState.ACTIVE;
        }
    }

    function verifyCredentialStatus(
        bytes32 commitment
    )
        public
        view
        override
        returns (
            bool exists,
            bool active,
            bool revoked,
            bool expired,
            address issuer,
            uint64 issuedAt,
            uint64 expiresAt
        )
    {
        CredentialRecord memory record = _credentials[commitment];
        if (record.issuedAt == 0) {
            return (false, false, false, false, address(0), 0, 0);
        }

        exists = true;
        revoked = record.revoked;
        expired = record.expiresAt != 0 && block.timestamp >= record.expiresAt;
        issuer = record.issuer;
        issuedAt = record.issuedAt;
        expiresAt = record.expiresAt;
        active = !revoked && !expired && issuerRegistry.isAuthorizedIssuer(issuer);
    }

    function registerDocumentHash(bytes32 documentHash, bytes32 ownerHash) external override {
        if (documentHash == bytes32(0) || ownerHash == bytes32(0)) {
            revert InvalidHash();
        }
        if (_documentAnchors[documentHash].anchoredAt != 0) {
            revert DocumentAlreadyAnchored(documentHash);
        }

        uint64 anchoredAt = uint64(block.timestamp);
        _documentAnchors[documentHash] = DocumentAnchor({
            documentHash: documentHash,
            ownerHash: ownerHash,
            anchoredBy: msg.sender,
            anchoredAt: anchoredAt
        });

        emit DocumentHashAnchored(documentHash, ownerHash, msg.sender, anchoredAt);
    }

    function verifyDocumentHash(
        bytes32 documentHash
    )
        external
        view
        override
        returns (bool exists, bytes32 ownerHash, address anchoredBy, uint64 anchoredAt)
    {
        DocumentAnchor memory anchor = _documentAnchors[documentHash];
        if (anchor.anchoredAt == 0) {
            return (false, bytes32(0), address(0), 0);
        }
        return (true, anchor.ownerHash, anchor.anchoredBy, anchor.anchoredAt);
    }

    function _issueCredential(
        bytes32 commitment,
        bytes32 subjectHash,
        bytes32 schemaHash,
        uint64 expiresAt
    ) internal {
        if (
            commitment == bytes32(0) ||
            subjectHash == bytes32(0) ||
            schemaHash == bytes32(0)
        ) {
            revert InvalidHash();
        }
        if (_credentials[commitment].issuedAt != 0) {
            revert CredentialAlreadyExists(commitment);
        }
        if (expiresAt != 0 && expiresAt <= block.timestamp) {
            revert InvalidExpiry(expiresAt);
        }

        uint64 issuedAt = uint64(block.timestamp);
        _credentials[commitment] = CredentialRecord({
            commitment: commitment,
            subjectHash: subjectHash,
            schemaHash: schemaHash,
            issuer: msg.sender,
            issuedAt: issuedAt,
            expiresAt: expiresAt,
            revoked: false,
            revokedAt: 0,
            revocationReason: ""
        });

        emit CredentialIssued(commitment, msg.sender, subjectHash, schemaHash, issuedAt, expiresAt);
    }
}
