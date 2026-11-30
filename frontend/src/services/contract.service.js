import { ethers } from 'ethers';
import * as credentialService from './credential.service';
import { EXPECTED_NETWORK_NAME } from '../utils/constants';

const syncedArtifacts = import.meta.glob('./artifacts/*.json', { eager: true });

function readLocalArtifacts() {
  const deploymentKey = Object.keys(syncedArtifacts).find((p) =>
    p.endsWith(`deployment.${EXPECTED_NETWORK_NAME}.json`)
  );
  const credKey = Object.keys(syncedArtifacts).find((p) => p.endsWith('/CredentialRegistry.json'));
  const issuerKey = Object.keys(syncedArtifacts).find((p) => p.endsWith('/IssuerRegistry.json'));

  if (!deploymentKey || !credKey || !issuerKey) {
    return null;
  }

  const deployment = syncedArtifacts[deploymentKey].default || syncedArtifacts[deploymentKey];
  const credArtifact = syncedArtifacts[credKey].default || syncedArtifacts[credKey];
  const issuerArtifact = syncedArtifacts[issuerKey].default || syncedArtifacts[issuerKey];

  return {
    network: deployment.network,
    chainId: deployment.chainId,
    contracts: deployment.contracts,
    abis: {
      CredentialRegistry: credArtifact.abi,
      IssuerRegistry: issuerArtifact.abi,
    },
  };
}

async function resolveContractConfig() {
  try {
    return await credentialService.getBlockchainConfig();
  } catch (err) {
    const local = readLocalArtifacts();
    if (local) return local;
    throw err;
  }
}

const CHAIN_METADATA = Object.freeze({
  31337: {
    chainName: 'Hardhat Localhost (DigiLocker)',
    rpcUrls: [import.meta?.env?.VITE_RPC_URL || 'http://127.0.0.1:8545'],
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  },
  11155111: {
    chainName: 'Ethereum Sepolia',
    rpcUrls: [import.meta?.env?.VITE_RPC_URL || 'https://rpc.sepolia.org'],
    nativeCurrency: { name: 'Sepolia Ether', symbol: 'ETH', decimals: 18 },
  },
});

export async function ensureExpectedChain(expectedChainId = 31337) {
  if (typeof window === 'undefined' || !window.ethereum) {
    throw new Error('MetaMask extension was not detected.');
  }

  const numericChainId = Number(expectedChainId);
  const hexChainId = `0x${numericChainId.toString(16)}`;

  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: hexChainId }],
    });
  } catch (err) {
    const code = err?.code ?? err?.data?.originalError?.code ?? err?.cause?.code;
    const isUnrecognized =
      code === 4902 ||
      /unrecognized chain id|wallet_addEthereumChain/i.test(String(err?.message || ''));

    if (code === 4001) {
      throw new Error('Network switch was rejected in MetaMask.');
    }

    if (isUnrecognized) {
      const meta = CHAIN_METADATA[numericChainId] || {
        chainName: `Custom EVM Chain (${numericChainId})`,
        rpcUrls: [import.meta?.env?.VITE_RPC_URL || 'http://127.0.0.1:8545'],
        nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
      };

      try {
        await window.ethereum.request({
          method: 'wallet_addEthereumChain',
          params: [
            {
              chainId: hexChainId,
              chainName: meta.chainName,
              rpcUrls: meta.rpcUrls,
              nativeCurrency: meta.nativeCurrency,
            },
          ],
        });
      } catch (addErr) {
        const addCode = addErr?.code ?? addErr?.data?.originalError?.code;
        if (addCode === 4001) {
          throw new Error('Adding the network was rejected in MetaMask.');
        }
        throw new Error(
          `Failed to add chain ${numericChainId} to MetaMask. Ensure your local Hardhat node is running (npm run chain:node) at ${meta.rpcUrls[0]}.`
        );
      }
      return;
    }

    throw new Error(`Please switch MetaMask to chain ID ${numericChainId} (hex ${hexChainId}).`);
  }
}

function extractRpcCode(err) {
  return (
    err?.code ??
    err?.error?.code ??
    err?.info?.error?.code ??
    err?.data?.originalError?.code ??
    err?.cause?.code ??
    null
  );
}

function isErrorCode(err, numericCode) {
  const code = extractRpcCode(err);
  if (Number(code) === numericCode) return true;
  const msg = String(err?.shortMessage || err?.message || '');
  return msg.includes(`"code": ${numericCode}`) || msg.includes(`"code":${numericCode}`);
}

async function requestAccountPermission() {
  try {
    await window.ethereum.request({
      method: 'wallet_requestPermissions',
      params: [{ eth_accounts: {} }],
    });
  } catch (permErr) {
    if (isErrorCode(permErr, 4001) || permErr?.code === 'ACTION_REJECTED') {
      throw new Error('Account authorization was rejected in MetaMask.');
    }
    throw permErr;
  }
  return window.ethereum.request({ method: 'eth_requestAccounts' });
}

async function getBrowserSigner(expectedChainId, { requireFunds = false } = {}) {
  if (typeof window === 'undefined' || !window.ethereum) {
    throw new Error('MetaMask extension was not detected.');
  }

  const initialProvider = new ethers.BrowserProvider(window.ethereum);
  let accounts = await initialProvider.send('eth_requestAccounts', []);
  if (!accounts || accounts.length === 0) {
    accounts = await requestAccountPermission();
  }

  const network = await initialProvider.getNetwork();
  if (expectedChainId && Number(network.chainId) !== Number(expectedChainId)) {
    await ensureExpectedChain(expectedChainId);
  }

  const activeProvider = new ethers.BrowserProvider(window.ethereum);
  accounts = await activeProvider.send('eth_requestAccounts', []);
  if (!accounts || accounts.length === 0) {
    accounts = await requestAccountPermission();
  }
  if (!accounts || accounts.length === 0) {
    throw new Error('No authorized MetaMask account selected. Connect an account and try again.');
  }

  const signer = await activeProvider.getSigner(accounts[0]);
  const address = (await signer.getAddress()).toLowerCase();

  if (requireFunds && Number(expectedChainId) === 31337) {
    const balance = await activeProvider.getBalance(address);
    if (balance === 0n) {
      throw new Error(
        `Active MetaMask account (${address}) has 0 ETH on Hardhat Localhost (31337). Switch MetaMask to an imported Hardhat test account or fund this address.`
      );
    }
  }

  return {
    provider: activeProvider,
    signer,
    address,
  };
}

function collectErrorText(err) {
  return [
    err?.shortMessage,
    err?.reason,
    err?.error?.message,
    err?.info?.error?.message,
    err?.data?.message,
    err?.data?.originalError?.message,
    err?.cause?.message,
    err?.message,
  ]
    .filter(Boolean)
    .join(' | ');
}

export function translateWalletError(err) {
  if (isErrorCode(err, 4001) || err?.code === 'ACTION_REJECTED') {
    return new Error('Transaction was rejected in MetaMask.');
  }

  const text = collectErrorText(err);

  if (
    err?.code === 'NONCE_EXPIRED' ||
    /nonce too (high|low)|invalid nonce|nonce has already been used/i.test(text)
  ) {
    const match = text.match(/Expected nonce to be (\d+) but got (\d+)/i);
    const detail = match ? ` (chain expects nonce ${match[1]}, MetaMask sent ${match[2]})` : '';
    return new Error(
      `MetaMask cached a stale transaction nonce${detail} from a previous local Hardhat session. In MetaMask, open Settings -> Advanced -> "Clear activity tab data" (or "Clear activity and nonce data"), then retry.`
    );
  }

  if (err?.code === 'INSUFFICIENT_FUNDS' || /insufficient funds/i.test(text)) {
    return new Error(
      'Insufficient ETH for gas in the active MetaMask account. On Hardhat Localhost (31337), import and select a Hardhat test account.'
    );
  }

  if (err?.code === 'CALL_EXCEPTION' || /execution reverted/i.test(text)) {
    if (err?.reason) {
      return new Error(`Transaction reverted on-chain: ${err.reason}`);
    }
    return new Error(
      'Transaction reverted on-chain. Verify that the active MetaMask account is authorized for this action and contract state is valid.'
    );
  }

  if (
    err?.code === 'NETWORK_ERROR' ||
    /failed to fetch|econnrefused|could not detect network/i.test(text)
  ) {
    return new Error(
      'Cannot reach the local blockchain RPC node. Ensure Hardhat is running at http://127.0.0.1:8545 (for example via npm run start:all).'
    );
  }

  return err instanceof Error ? err : new Error(text || 'Blockchain transaction failed.');
}

async function sendWithAuthRetry(expectedChainId, { requireFunds = true } = {}, runner) {
  try {
    const { signer, address } = await getBrowserSigner(expectedChainId, { requireFunds });
    return await runner({ signer, address });
  } catch (err) {
    if (isErrorCode(err, 4001) || err?.code === 'ACTION_REJECTED') {
      throw translateWalletError(err);
    }

    const isUnauthorized =
      isErrorCode(err, 4100) ||
      /not been authorized by the user/i.test(collectErrorText(err));

    if (isUnauthorized && typeof window !== 'undefined' && window.ethereum) {
      try {
        await requestAccountPermission();
        const { signer, address } = await getBrowserSigner(expectedChainId, { requireFunds });
        return await runner({ signer, address });
      } catch (retryErr) {
        if (
          isErrorCode(retryErr, 4100) ||
          /not been authorized by the user/i.test(collectErrorText(retryErr))
        ) {
          throw new Error(
            retryErr?.shortMessage ||
              retryErr?.message ||
              'MetaMask account is not authorized for eth_sendTransaction on this site.'
          );
        }
        throw translateWalletError(retryErr);
      }
    }

    throw translateWalletError(err);
  }
}

async function executeContractTx(contractKey, invokeFn) {
  const config = await resolveContractConfig();
  return sendWithAuthRetry(config.chainId, { requireFunds: true }, async ({ signer }) => {
    const contract = new ethers.Contract(
      config.contracts[contractKey],
      config.abis[contractKey],
      signer
    );
    const tx = await invokeFn(contract);
    const receipt = await tx.wait();
    return receipt.hash;
  });
}

export async function signCredentialMessage(message) {
  return sendWithAuthRetry(null, { requireFunds: false }, ({ signer }) =>
    signer.signMessage(message)
  );
}

export async function issueCredentialOnChain({
  commitment,
  subjectHash,
  schemaHash,
  expiresAtUnix = 0,
}) {
  return executeContractTx('CredentialRegistry', (contract) =>
    contract.issueCredential(commitment, subjectHash, schemaHash, expiresAtUnix)
  );
}

export async function issueCredentialsBatchOnChain(preparedItems) {
  const commitments = preparedItems.map((i) => i.commitment);
  const subjectHashes = preparedItems.map((i) => i.subjectHash);
  const schemaHashes = preparedItems.map((i) => i.schemaHash);
  const expiresAts = preparedItems.map((i) => i.expiresAtUnix || 0);

  return executeContractTx('CredentialRegistry', (contract) =>
    contract.issueCredentialsBatch(commitments, subjectHashes, schemaHashes, expiresAts)
  );
}

export async function revokeCredentialOnChain({ commitment, reason }) {
  return executeContractTx('CredentialRegistry', (contract) =>
    contract.revokeCredential(commitment, reason)
  );
}

export async function anchorDocumentHashOnChain({ documentHash, ownerHash }) {
  return executeContractTx('CredentialRegistry', (contract) =>
    contract.registerDocumentHash(documentHash, ownerHash)
  );
}

export async function authorizeIssuerOnChain({ issuerAddress, name, metadataURI = '' }) {
  return executeContractTx('IssuerRegistry', (contract) =>
    contract.authorizeIssuer(issuerAddress, name, metadataURI)
  );
}

export async function removeIssuerAuthorizationOnChain(issuerAddress) {
  return executeContractTx('IssuerRegistry', (contract) =>
    contract.removeIssuerAuthorization(issuerAddress)
  );
}
