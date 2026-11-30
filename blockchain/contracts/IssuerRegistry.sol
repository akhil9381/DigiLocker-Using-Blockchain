// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IIssuerRegistry} from "./interfaces/IIssuerRegistry.sol";

/**
 * @title IssuerRegistry
 * @notice Admin-governed allowlist of authorized institutional credential issuers.
 */
contract IssuerRegistry is Ownable, IIssuerRegistry {
    mapping(address => IssuerInfo) private _issuers;
    address[] private _issuerList;
    mapping(address => bool) private _knownIssuer;

    error ZeroAddress();
    error EmptyName();
    error IssuerAlreadyActive(address issuer);
    error IssuerNotFound(address issuer);

    event IssuerRegistered(
        address indexed issuer,
        string name,
        string metadataURI,
        uint64 timestamp
    );
    event IssuerStatusUpdated(address indexed issuer, bool active, uint64 timestamp);
    event IssuerAuthorized(address indexed issuer, string name, uint64 timestamp);
    event IssuerAuthorizationRemoved(address indexed issuer, uint64 timestamp);

    constructor() Ownable(msg.sender) {}

    function registerIssuer(
        address issuer,
        string calldata name,
        string calldata metadataURI
    ) external onlyOwner {
        _registerIssuer(issuer, name, metadataURI);
    }

    function authorizeIssuer(
        address issuer,
        string calldata name,
        string calldata metadataURI
    ) external override onlyOwner {
        _registerIssuer(issuer, name, metadataURI);
        emit IssuerAuthorized(issuer, name, uint64(block.timestamp));
    }

    function setIssuerStatus(address issuer, bool active) external onlyOwner {
        _setIssuerStatus(issuer, active);
    }

    function removeIssuerAuthorization(address issuer) external override onlyOwner {
        _setIssuerStatus(issuer, false);
        emit IssuerAuthorizationRemoved(issuer, uint64(block.timestamp));
    }

    function isAuthorizedIssuer(address issuer) external view override returns (bool) {
        return _issuers[issuer].active;
    }

    function getIssuer(address issuer) external view override returns (IssuerInfo memory) {
        if (!_knownIssuer[issuer]) revert IssuerNotFound(issuer);
        return _issuers[issuer];
    }

    function getAllIssuers() external view returns (address[] memory) {
        return _issuerList;
    }

    function _registerIssuer(
        address issuer,
        string calldata name,
        string calldata metadataURI
    ) internal {
        if (issuer == address(0)) revert ZeroAddress();
        if (bytes(name).length == 0) revert EmptyName();

        uint64 nowTs = uint64(block.timestamp);

        if (_knownIssuer[issuer]) {
            if (_issuers[issuer].active) revert IssuerAlreadyActive(issuer);
            _issuers[issuer].name = name;
            _issuers[issuer].metadataURI = metadataURI;
            _issuers[issuer].active = true;
            _issuers[issuer].updatedAt = nowTs;
        } else {
            _knownIssuer[issuer] = true;
            _issuerList.push(issuer);
            _issuers[issuer] = IssuerInfo({
                name: name,
                metadataURI: metadataURI,
                active: true,
                registeredAt: nowTs,
                updatedAt: nowTs
            });
        }

        emit IssuerRegistered(issuer, name, metadataURI, nowTs);
    }

    function _setIssuerStatus(address issuer, bool active) internal {
        if (!_knownIssuer[issuer]) revert IssuerNotFound(issuer);

        uint64 nowTs = uint64(block.timestamp);
        _issuers[issuer].active = active;
        _issuers[issuer].updatedAt = nowTs;

        emit IssuerStatusUpdated(issuer, active, nowTs);
    }
}
