import { createContext, useCallback, useEffect, useState } from 'react';
import { ethers } from 'ethers';
import { ensureExpectedChain } from '../services/contract.service';
import { EXPECTED_CHAIN_ID } from '../utils/constants';

export const WalletContext = createContext(null);

export function WalletProvider({ children }) {
  const [account, setAccount] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState(null);

  const hasProvider = typeof window !== 'undefined' && Boolean(window.ethereum);

  useEffect(() => {
    if (!hasProvider) return undefined;

    const handleAccountsChanged = (accounts) => {
      setAccount(accounts[0] ? accounts[0].toLowerCase() : null);
    };

    const handleChainChanged = (hexChainId) => {
      setChainId(Number.parseInt(hexChainId, 16));
    };

    window.ethereum.on('accountsChanged', handleAccountsChanged);
    window.ethereum.on('chainChanged', handleChainChanged);

    return () => {
      window.ethereum.removeListener('accountsChanged', handleAccountsChanged);
      window.ethereum.removeListener('chainChanged', handleChainChanged);
    };
  }, [hasProvider]);

  const connectWallet = useCallback(async () => {
    if (!hasProvider) {
      const msg = 'MetaMask extension was not detected in this browser.';
      setError(msg);
      throw new Error(msg);
    }

    setConnecting(true);
    setError(null);
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      await provider.send('eth_requestAccounts', []);
      const signer = await provider.getSigner();
      const address = (await signer.getAddress()).toLowerCase();
      const network = await provider.getNetwork();

      setAccount(address);
      setChainId(Number(network.chainId));
      return { address, chainId: Number(network.chainId) };
    } catch (err) {
      const msg = err?.message || 'Failed to connect MetaMask';
      setError(msg);
      throw err;
    } finally {
      setConnecting(false);
    }
  }, [hasProvider]);

  const disconnectWallet = useCallback(() => {
    setAccount(null);
    setChainId(null);
    setError(null);
  }, []);

  const switchNetwork = useCallback(async () => {
    if (!hasProvider) {
      throw new Error('MetaMask extension was not detected.');
    }
    setError(null);
    await ensureExpectedChain(EXPECTED_CHAIN_ID);
    const provider = new ethers.BrowserProvider(window.ethereum);
    const network = await provider.getNetwork();
    const numericId = Number(network.chainId);
    setChainId(numericId);
    return numericId;
  }, [hasProvider]);

  const signMessage = useCallback(
    async (message) => {
      if (!hasProvider) {
        throw new Error('MetaMask extension was not detected.');
      }
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      return signer.signMessage(message);
    },
    [hasProvider]
  );

  return (
    <WalletContext.Provider
      value={{
        hasProvider,
        account,
        chainId,
        isConnected: Boolean(account),
        isCorrectNetwork: chainId === null ? true : chainId === EXPECTED_CHAIN_ID,
        connecting,
        error,
        connectWallet,
        disconnectWallet,
        switchNetwork,
        signMessage,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}
