import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckSquare,
  ClipboardCheck,
  QrCode,
  ScrollText,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import * as credentialService from '../../services/credential.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import { formatDateTime, truncateAddress } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { StatusBadge } from '../../components/common/StatusBadge';
import { WalletLinkCard } from '../../components/common/WalletLinkCard';

export function VerifierDashboard() {
  const { user } = useAuth();
  const [commitmentInput, setCommitmentInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  async function handleVerifyCommitment(e) {
    e.preventDefault();
    setError(null);
    setResult(null);

    const cleaned = commitmentInput.trim();
    if (!/^0x[a-fA-F0-9]{64}$/.test(cleaned)) {
      setError('Enter a valid 32-byte commitment hash (0x followed by 64 hex characters).');
      return;
    }

    setChecking(true);
    try {
      const data = await credentialService.verifyByCommitment(cleaned);
      setResult(data);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to verify commitment on-chain'));
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Verifier Console</h1>
        <p className="mt-1 text-sm text-slate-600">
          Welcome, {user?.organizationName || user?.fullName}. Request verification, scan QR
          codes, verify Groth16 Zero-Knowledge Proofs, and check live on-chain credential status.
        </p>
      </div>

      <WalletLinkCard />

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">
          Verify Credential Commitment On-Chain
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Checks CredentialRegistry.sol for existence, issuer authorization, expiration, issuer
          signature, and revocation without revealing private claims.
        </p>

        <form onSubmit={handleVerifyCommitment} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={commitmentInput}
              onChange={(e) => setCommitmentInput(e.target.value)}
              placeholder="0x... (64-hex credential commitment)"
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <Button type="submit" loading={checking}>
            Verify On-Chain
          </Button>
        </form>

        {error && (
          <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        )}

        {result && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-800">On-Chain Registry Verdict</span>
              <StatusBadge
                status={
                  !result.onChain.exists
                    ? 'FAILURE'
                    : result.onChain.active
                      ? 'VERIFIED'
                      : result.onChain.revoked
                        ? 'REVOKED'
                        : 'EXPIRED'
                }
                label={
                  !result.onChain.exists
                    ? 'NOT FOUND'
                    : result.onChain.active
                      ? 'ACTIVE & VALID'
                      : result.onChain.revoked
                        ? 'REVOKED'
                        : 'EXPIRED'
                }
              />
            </div>

            {result.onChain.exists && (
              <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                <div>
                  <dt className="text-slate-500">Issuer Wallet</dt>
                  <dd className="font-mono text-slate-800">
                    {truncateAddress(result.onChain.issuer, 10, 8)}
                  </dd>
                </div>
                {result.credential && (
                  <div>
                    <dt className="text-slate-500">Institution / Title</dt>
                    <dd className="text-slate-800">
                      {result.credential.issuerName} · {result.credential.title}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-slate-500">Issuer Digital Signature</dt>
                  <dd className="font-semibold text-slate-800">
                    {!result.issuerSignature?.present
                      ? 'Not Attached'
                      : result.issuerSignature.valid
                        ? 'ECDSA Verified'
                        : 'Invalid Signature'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Issued At</dt>
                  <dd className="text-slate-800">
                    {formatDateTime(new Date(result.onChain.issuedAt * 1000).toISOString())}
                  </dd>
                </div>
                {result.credential?.revocationReason && (
                  <div className="sm:col-span-2">
                    <dt className="text-rose-600">Revocation Reason</dt>
                    <dd className="text-rose-700">{result.credential.revocationReason}</dd>
                  </div>
                )}
              </dl>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          to="/verifier/requests"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
        >
          <ClipboardCheck className="h-6 w-6 text-indigo-600" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">Verification Requests</h3>
          <p className="mt-1 text-xs text-slate-600">
            Request ZKP thresholds or specific credential attributes with user consent.
          </p>
        </Link>

        <Link
          to="/verifier/qr-verify"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
        >
          <QrCode className="h-6 w-6 text-indigo-600" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">QR Code Scanner</h3>
          <p className="mt-1 text-xs text-slate-600">
            Scan camera/PNG QR codes to check issuer authenticity and revocation live.
          </p>
        </Link>

        <Link
          to="/verifier/verify"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
        >
          <CheckSquare className="h-6 w-6 text-indigo-600" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">Verify ZKP Claims</h3>
          <p className="mt-1 text-xs text-slate-600">
            Verify all 5 Groth16 circuits and download compliance reports.
          </p>
        </Link>

        <Link
          to="/verifier/shares"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
        >
          <ShieldAlert className="h-6 w-6 text-indigo-600" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">Consented Shares</h3>
          <p className="mt-1 text-xs text-slate-600">
            Access time-bound documents and selectively disclosed attributes.
          </p>
        </Link>
      </div>

      <Link
        to="/audit"
        className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-700 shadow-sm transition hover:border-indigo-300"
      >
        <ScrollText className="h-5 w-5 text-indigo-600" />
        <span>Inspect your organization&apos;s complete verification and audit history.</span>
      </Link>
    </div>
  );
}
