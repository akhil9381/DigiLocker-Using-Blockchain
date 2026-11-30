'use strict';

const { ethers } = require('ethers');
const snarkjs = require('snarkjs');
const { getBlockchainContext } = require('../config/blockchain');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');

function wrapRpcError(err, fallbackMessage) {
  if (err instanceof ApiError) {
    return err;
  }
  logger.error({ err }, fallbackMessage);
  return new ApiError(502, fallbackMessage, 'BLOCKCHAIN_RPC_ERROR');
}

function getPublicConfig() {
  const { deployment, abis } = getBlockchainContext();
  return {
    network: deployment.network,
    chainId: deployment.chainId,
    contracts: deployment.contracts,
    abis,
  };
}

async function getBlockchainHealth() {
  try {
    const { provider, deployment } = getBlockchainContext();
    const blockNumber = await provider.getBlockNumber();
    return {
      connected: true,
      network: deployment.network,
      chainId: deployment.chainId,
      blockNumber,
      contracts: deployment.contracts,
    };
  } catch (err) {
    logger.warn({ err }, 'Blockchain RPC unreachable during health inspection');
    return {
      connected: false,
      network: process.env.BLOCKCHAIN_NETWORK || 'localhost',
      chainId: null,
      blockNumber: null,
      contracts: null,
    };
  }
}

async function isAuthorizedIssuer(walletAddress) {
  if (!walletAddress) return false;
  try {
    const { issuerRegistry } = getBlockchainContext();
    return Boolean(await issuerRegistry.isAuthorizedIssuer(walletAddress));
  } catch (err) {
    throw wrapRpcError(err, 'Failed to query IssuerRegistry on blockchain');
  }
}

async function getIssuerOnChain(walletAddress) {
  if (!walletAddress) {
    return { registered: false, active: false };
  }
  try {
    const { issuerRegistry } = getBlockchainContext();
    const active = Boolean(await issuerRegistry.isAuthorizedIssuer(walletAddress));
    try {
      const info = await issuerRegistry.getIssuer(walletAddress);
      return {
        registered: true,
        name: info.name,
        metadataURI: info.metadataURI,
        active: Boolean(info.active),
        registeredAt: Number(info.registeredAt) || null,
        updatedAt: Number(info.updatedAt) || null,
      };
    } catch {
      return { registered: false, active };
    }
  } catch (err) {
    throw wrapRpcError(err, 'Failed to fetch issuer details from blockchain');
  }
}

async function verifyCredentialOnChain(commitment) {
  try {
    const { credentialRegistry } = getBlockchainContext();
    const result = await credentialRegistry.verifyCredentialStatus(commitment);

    return {
      exists: Boolean(result.exists),
      active: Boolean(result.active),
      revoked: Boolean(result.revoked),
      expired: Boolean(result.expired),
      issuer: result.issuer === ethers.ZeroAddress ? null : result.issuer.toLowerCase(),
      issuedAt: Number(result.issuedAt) || null,
      expiresAt: Number(result.expiresAt) || null,
    };
  } catch (err) {
    throw wrapRpcError(err, 'Failed to verify credential status on blockchain');
  }
}

async function verifyIssuanceTx({ txHash, expectedCommitment, expectedIssuerWallet }) {
  try {
    const { provider, deployment, credentialRegistry } = getBlockchainContext();
    const receipt = await provider.getTransactionReceipt(txHash);

    if (!receipt || receipt.status !== 1) {
      throw new ApiError(400, 'Issuance transaction was not mined or reverted', 'INVALID_TX');
    }

    if (
      !receipt.to ||
      receipt.to.toLowerCase() !== deployment.contracts.CredentialRegistry.toLowerCase()
    ) {
      throw new ApiError(
        400,
        'Transaction target does not match deployed CredentialRegistry contract',
        'INVALID_TX_TARGET'
      );
    }

    let issuedEvent = null;
    for (const log of receipt.logs) {
      if (log.address.toLowerCase() !== deployment.contracts.CredentialRegistry.toLowerCase()) {
        continue;
      }
      try {
        const parsed = credentialRegistry.interface.parseLog(log);
        if (parsed && parsed.name === 'CredentialIssued') {
          issuedEvent = parsed;
          break;
        }
      } catch {
        // Ignore unrelated logs
      }
    }

    if (!issuedEvent) {
      throw new ApiError(
        400,
        'CredentialIssued event was not found in transaction logs',
        'MISSING_ISSUANCE_EVENT'
      );
    }

    if (issuedEvent.args.commitment.toLowerCase() !== expectedCommitment.toLowerCase()) {
      throw new ApiError(
        400,
        'On-chain commitment does not match prepared credential commitment',
        'COMMITMENT_MISMATCH'
      );
    }

    if (issuedEvent.args.issuer.toLowerCase() !== expectedIssuerWallet.toLowerCase()) {
      throw new ApiError(
        403,
        'On-chain transaction issuer does not match your linked wallet',
        'ISSUER_WALLET_MISMATCH'
      );
    }

    return {
      blockNumber: receipt.blockNumber,
      issuedAtUnix: Number(issuedEvent.args.issuedAt),
      expiresAtUnix: Number(issuedEvent.args.expiresAt),
      subjectHash: issuedEvent.args.subjectHash,
      schemaHash: issuedEvent.args.schemaHash,
    };
  } catch (err) {
    throw wrapRpcError(err, 'Failed to verify credential issuance transaction on blockchain');
  }
}

async function verifyBatchIssuanceTx({ txHash, expectedCommitments, expectedIssuerWallet }) {
  try {
    const { provider, deployment, credentialRegistry } = getBlockchainContext();
    const receipt = await provider.getTransactionReceipt(txHash);

    if (!receipt || receipt.status !== 1) {
      throw new ApiError(400, 'Batch issuance transaction was not mined or reverted', 'INVALID_TX');
    }

    if (
      !receipt.to ||
      receipt.to.toLowerCase() !== deployment.contracts.CredentialRegistry.toLowerCase()
    ) {
      throw new ApiError(
        400,
        'Transaction target does not match deployed CredentialRegistry contract',
        'INVALID_TX_TARGET'
      );
    }

    const issuedByCommitment = new Map();
    for (const log of receipt.logs) {
      if (log.address.toLowerCase() !== deployment.contracts.CredentialRegistry.toLowerCase()) {
        continue;
      }
      try {
        const parsed = credentialRegistry.interface.parseLog(log);
        if (parsed && parsed.name === 'CredentialIssued') {
          if (parsed.args.issuer.toLowerCase() !== expectedIssuerWallet.toLowerCase()) {
            throw new ApiError(
              403,
              'Batch transaction issuer does not match your linked wallet',
              'ISSUER_WALLET_MISMATCH'
            );
          }
          issuedByCommitment.set(parsed.args.commitment.toLowerCase(), {
            blockNumber: receipt.blockNumber,
            issuedAtUnix: Number(parsed.args.issuedAt),
            expiresAtUnix: Number(parsed.args.expiresAt),
            subjectHash: parsed.args.subjectHash,
            schemaHash: parsed.args.schemaHash,
          });
        }
      } catch (innerErr) {
        if (innerErr instanceof ApiError) throw innerErr;
      }
    }

    for (const commitment of expectedCommitments) {
      if (!issuedByCommitment.has(commitment.toLowerCase())) {
        throw new ApiError(
          400,
          `Missing CredentialIssued event for commitment ${commitment} in batch transaction`,
          'COMMITMENT_MISMATCH'
        );
      }
    }

    return issuedByCommitment;
  } catch (err) {
    throw wrapRpcError(err, 'Failed to verify batch issuance transaction on blockchain');
  }
}

async function verifyRevocationTx({ txHash, expectedCommitment, expectedIssuerWallet }) {
  try {
    const { provider, deployment, credentialRegistry } = getBlockchainContext();
    const receipt = await provider.getTransactionReceipt(txHash);

    if (!receipt || receipt.status !== 1) {
      throw new ApiError(400, 'Revocation transaction was not mined or reverted', 'INVALID_TX');
    }

    if (
      !receipt.to ||
      receipt.to.toLowerCase() !== deployment.contracts.CredentialRegistry.toLowerCase()
    ) {
      throw new ApiError(
        400,
        'Transaction target does not match deployed CredentialRegistry contract',
        'INVALID_TX_TARGET'
      );
    }

    let revokedEvent = null;
    for (const log of receipt.logs) {
      if (log.address.toLowerCase() !== deployment.contracts.CredentialRegistry.toLowerCase()) {
        continue;
      }
      try {
        const parsed = credentialRegistry.interface.parseLog(log);
        if (parsed && parsed.name === 'CredentialRevoked') {
          revokedEvent = parsed;
          break;
        }
      } catch {
        // Ignore unrelated logs
      }
    }

    if (!revokedEvent) {
      throw new ApiError(
        400,
        'CredentialRevoked event was not found in transaction logs',
        'MISSING_REVOCATION_EVENT'
      );
    }

    if (revokedEvent.args.commitment.toLowerCase() !== expectedCommitment.toLowerCase()) {
      throw new ApiError(400, 'Revocation event commitment mismatch', 'COMMITMENT_MISMATCH');
    }

    if (revokedEvent.args.issuer.toLowerCase() !== expectedIssuerWallet.toLowerCase()) {
      throw new ApiError(
        403,
        'Revocation transaction signer does not match issuing wallet',
        'ISSUER_WALLET_MISMATCH'
      );
    }

    return {
      blockNumber: receipt.blockNumber,
      revokedAtUnix: Number(revokedEvent.args.revokedAt),
      reason: revokedEvent.args.reason,
    };
  } catch (err) {
    throw wrapRpcError(err, 'Failed to verify credential revocation transaction on blockchain');
  }
}

async function verifyDocumentAnchorTx({ txHash, expectedDocumentHash, expectedOwnerHash }) {
  try {
    const { provider, deployment, credentialRegistry } = getBlockchainContext();
    const receipt = await provider.getTransactionReceipt(txHash);

    if (!receipt || receipt.status !== 1) {
      throw new ApiError(400, 'Document anchor transaction was not mined or reverted', 'INVALID_TX');
    }

    if (
      !receipt.to ||
      receipt.to.toLowerCase() !== deployment.contracts.CredentialRegistry.toLowerCase()
    ) {
      throw new ApiError(
        400,
        'Transaction target does not match deployed CredentialRegistry contract',
        'INVALID_TX_TARGET'
      );
    }

    let anchorEvent = null;
    for (const log of receipt.logs) {
      if (log.address.toLowerCase() !== deployment.contracts.CredentialRegistry.toLowerCase()) {
        continue;
      }
      try {
        const parsed = credentialRegistry.interface.parseLog(log);
        if (parsed && parsed.name === 'DocumentHashAnchored') {
          anchorEvent = parsed;
          break;
        }
      } catch {
        // Ignore unrelated logs
      }
    }

    if (!anchorEvent) {
      throw new ApiError(
        400,
        'DocumentHashAnchored event was not found in transaction logs',
        'MISSING_ANCHOR_EVENT'
      );
    }

    if (anchorEvent.args.documentHash.toLowerCase() !== expectedDocumentHash.toLowerCase()) {
      throw new ApiError(400, 'Anchored document hash does not match file SHA-256', 'HASH_MISMATCH');
    }

    if (anchorEvent.args.ownerHash.toLowerCase() !== expectedOwnerHash.toLowerCase()) {
      throw new ApiError(403, 'Anchored owner hash does not match your account', 'OWNER_MISMATCH');
    }

    return {
      blockNumber: receipt.blockNumber,
      anchoredAtUnix: Number(anchorEvent.args.anchoredAt),
      anchoredBy: anchorEvent.args.anchoredBy.toLowerCase(),
    };
  } catch (err) {
    throw wrapRpcError(err, 'Failed to verify document anchor transaction on blockchain');
  }
}

async function verifyDocumentHashOnChain(documentHash) {
  try {
    const { credentialRegistry } = getBlockchainContext();
    const result = await credentialRegistry.verifyDocumentHash(documentHash);
    return {
      exists: Boolean(result.exists),
      ownerHash: result.exists ? result.ownerHash : null,
      anchoredBy:
        result.anchoredBy === ethers.ZeroAddress ? null : result.anchoredBy.toLowerCase(),
      anchoredAt: Number(result.anchoredAt) || null,
    };
  } catch (err) {
    throw wrapRpcError(err, 'Failed to verify document hash on blockchain');
  }
}

async function verifyProofOnChain({ circuitName, proof, publicSignals }) {
  try {
    const { verifiers } = getBlockchainContext();
    const verifierContract = verifiers?.[circuitName];
    if (!verifierContract) {
      throw new ApiError(
        503,
        `On-chain Groth16 verifier for "${circuitName}" is not deployed or synced.`,
        'VERIFIER_NOT_DEPLOYED'
      );
    }

    const rawCalldata = await snarkjs.groth16.exportSolidityCallData(proof, publicSignals);
    const [a, b, c, input] = JSON.parse(`[${rawCalldata}]`);
    return Boolean(await verifierContract.verifyProof(a, b, c, input));
  } catch (err) {
    throw wrapRpcError(err, 'Failed to verify Groth16 proof on-chain');
  }
}

module.exports = {
  getPublicConfig,
  getBlockchainHealth,
  isAuthorizedIssuer,
  getIssuerOnChain,
  verifyCredentialOnChain,
  verifyIssuanceTx,
  verifyBatchIssuanceTx,
  verifyRevocationTx,
  verifyDocumentAnchorTx,
  verifyDocumentHashOnChain,
  verifyProofOnChain,
};
