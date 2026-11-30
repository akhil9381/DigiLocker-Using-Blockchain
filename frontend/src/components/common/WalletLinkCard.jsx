import { useState } from 'react';
import { CheckCircle2, Wallet, AlertTriangle } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useWallet } from '../../hooks/useWallet';
import * as authService from '../../services/auth.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import { EXPECTED_CHAIN_ID, EXPECTED_NETWORK_NAME } from '../../utils/constants';
import { truncateAddress } from '../../utils/formatters';
import { Button } from './Button';

export function WalletLinkCard() {
  const { user, refreshUser } = useAuth();
  const {
    hasProvider,
    account,
    chainId,
    isCorrectNetwork,
    connecting,
    connectWallet,
    switchNetwork,
    signMessage,
  } = useWallet();

  const [linking, setLinking] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [feedback, setFeedback] = useState(null);

  async function handleConnectAndLink() {
    setFeedback(null);
    setLinking(true);
    try {
      const { address } = await connectWallet();
      const challenge = await authService.requestWalletChallenge();
      const signature = await signMessage(challenge.message);
      await authService.linkWallet({ walletAddress: address, signature });
      await refreshUser();
      setFeedback({
        type: 'success',
        message: `Wallet ${truncateAddress(address)} linked to your account.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to link Ethereum wallet'),
      });
    } finally {
      setLinking(false);
    }
  }

  async function handleSwitchNetwork() {
    setFeedback(null);
    setSwitching(true);
    try {
      const nextChainId = await switchNetwork();
      setFeedback({
        type: 'success',
        message: `MetaMask switched to ${EXPECTED_NETWORK_NAME} (chain ID ${nextChainId}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to switch MetaMask network'),
      });
    } finally {
      setSwitching(false);
    }
  }

  const isLinked = Boolean(user?.walletAddress);
  const addressMatches =
    isLinked && account && user.walletAddress.toLowerCase() === account.toLowerCase();

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Wallet className="h-5 w-5 text-indigo-600" />
            <h3 className="text-base font-semibold text-slate-900">Ethereum Wallet Identity</h3>
          </div>
          <p className="text-sm text-slate-600">
            {isLinked ? (
              <>
                Linked wallet:{' '}
                <span className="font-mono font-medium text-slate-900">
                  {truncateAddress(user.walletAddress)}
                </span>
              </>
            ) : (
              'Link your MetaMask wallet via signed challenge to sign or verify on-chain credential transactions.'
            )}
          </p>
        </div>

        <Button
          onClick={handleConnectAndLink}
          loading={connecting || linking}
          disabled={!hasProvider}
          variant={isLinked ? 'secondary' : 'primary'}
        >
          {isLinked ? 'Relink MetaMask Wallet' : 'Connect & Link MetaMask'}
        </Button>
      </div>

      {!hasProvider && (
        <p className="mt-3 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          MetaMask was not detected. Enable the MetaMask browser extension to link a wallet.
        </p>
      )}

      {account && !isCorrectNetwork && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Connected to chain ID {chainId}. Expected {EXPECTED_NETWORK_NAME} (chain ID{' '}
            {EXPECTED_CHAIN_ID}).
          </span>
          <Button
            size="sm"
            variant="secondary"
            loading={switching}
            onClick={handleSwitchNetwork}
          >
            Switch / Add Network
          </Button>
        </div>
      )}

      {isLinked && addressMatches && (
        <p className="mt-3 flex items-center gap-2 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="h-4 w-4" />
          Active MetaMask account matches your verified profile wallet.
        </p>
      )}

      {feedback && (
        <p
          className={`mt-3 rounded-lg px-3 py-2 text-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800'
              : 'bg-rose-50 text-rose-800'
          }`}
        >
          {feedback.message}
        </p>
      )}
    </div>
  );
}
