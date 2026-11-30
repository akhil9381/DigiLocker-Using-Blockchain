// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IIssuerRegistry {
    struct IssuerInfo {
        string name;
        string metadataURI;
        bool active;
        uint64 registeredAt;
        uint64 updatedAt;
    }

    function authorizeIssuer(
        address issuer,
        string calldata name,
        string calldata metadataURI
    ) external;

    function removeIssuerAuthorization(address issuer) external;

    function isAuthorizedIssuer(address issuer) external view returns (bool);

    function getIssuer(address issuer) external view returns (IssuerInfo memory);
}
