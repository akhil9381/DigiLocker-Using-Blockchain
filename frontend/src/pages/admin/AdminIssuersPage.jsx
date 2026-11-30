import { useCallback, useEffect, useState } from 'react';
import { Building2, CheckCircle2, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import * as adminService from '../../services/admin.service';
import * as contractService from '../../services/contract.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import { truncateAddress } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { StatusBadge } from '../../components/common/StatusBadge';

export function AdminIssuersPage() {
  const [issuers, setIssuers] = useState([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [banner, setBanner] = useState(null);

  const loadIssuers = useCallback(async () => {
    setLoading(true);
    try {
      const params = { limit: 40 };
      if (filter) params.issuerApprovalStatus = filter;
      const res = await adminService.listIssuers(params);
      setIssuers(res.issuers);
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to load issuers'),
      });
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    loadIssuers();
  }, [loadIssuers]);

  async function handleDbApproval(issuer, status) {
    setBusyId(issuer.id);
    setBanner(null);
    try {
      await adminService.updateIssuerApproval(issuer.id, {
        status,
        note: `Updated by admin to ${status}`,
      });
      setBanner({
        type: 'success',
        message: `${issuer.institutionName} marked as ${status}.`,
      });
      await loadIssuers();
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to update issuer approval'),
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleAuthorizeOnChain(issuer) {
    if (!issuer.walletAddress) {
      setBanner({
        type: 'error',
        message: 'Issuer must link an Ethereum wallet before on-chain authorization.',
      });
      return;
    }
    setBusyId(issuer.id);
    setBanner(null);
    try {
      const txHash = await contractService.authorizeIssuerOnChain({
        issuerAddress: issuer.walletAddress,
        name: issuer.institutionName || issuer.fullName,
        metadataURI: issuer.institutionRegistrationId || '',
      });
      if (issuer.issuerApprovalStatus !== 'APPROVED') {
        await adminService.updateIssuerApproval(issuer.id, {
          status: 'APPROVED',
          note: `Authorized on-chain tx ${txHash}`,
        });
      }
      setBanner({
        type: 'success',
        message: `Authorized ${issuer.institutionName} on IssuerRegistry.sol (tx: ${truncateAddress(txHash, 10, 8)}).`,
      });
      await loadIssuers();
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(
          err,
          'MetaMask authorization failed (ensure IssuerRegistry owner wallet #0 is active)'
        ),
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleRevokeOnChain(issuer) {
    setBusyId(issuer.id);
    setBanner(null);
    try {
      const txHash = await contractService.removeIssuerAuthorizationOnChain(issuer.walletAddress);
      setBanner({
        type: 'success',
        message: `Removed on-chain authorization for ${issuer.institutionName} (tx: ${truncateAddress(txHash, 10, 8)}).`,
      });
      await loadIssuers();
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to remove on-chain issuer authorization'),
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Issuer Approval & On-Chain Governance</h1>
          <p className="mt-1 text-sm text-slate-600">
            Approve institutional applications and authorize or revoke wallets on{' '}
            <span className="font-mono">IssuerRegistry.sol</span> using owner Account #0.
          </p>
        </div>

        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
        >
          <option value="">All Approval States</option>
          <option value="PENDING">PENDING</option>
          <option value="APPROVED">APPROVED</option>
          <option value="REJECTED">REJECTED</option>
        </select>
      </div>

      {banner && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>{banner.message}</span>
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading issuers...
        </div>
      ) : issuers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Building2 className="mx-auto h-10 w-10 text-slate-400" />
          <p className="mt-2 text-sm text-slate-500">No issuers match the selected filter.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {issuers.map((issuer) => (
            <div
              key={issuer.id}
              className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center"
            >
              <div className="space-y-1 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    {issuer.institutionName || issuer.fullName}
                  </span>
                  <StatusBadge status={issuer.issuerApprovalStatus || 'PENDING'} />
                  <StatusBadge
                    status={issuer.onChain?.active ? 'VERIFIED' : 'PENDING'}
                    label={issuer.onChain?.active ? 'On-Chain Active' : 'Not Authorized On-Chain'}
                  />
                </div>
                <p className="text-slate-600">
                  Contact: {issuer.fullName} ({issuer.email})
                  {issuer.institutionRegistrationId
                    ? ` · Reg ID: ${issuer.institutionRegistrationId}`
                    : ''}
                </p>
                <p className="font-mono text-slate-500">
                  Wallet: {issuer.walletAddress ? truncateAddress(issuer.walletAddress, 10, 8) : 'Unlinked'}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {issuer.issuerApprovalStatus !== 'APPROVED' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busyId === issuer.id}
                    onClick={() => handleDbApproval(issuer, 'APPROVED')}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Approve DB
                  </Button>
                )}
                {issuer.issuerApprovalStatus !== 'REJECTED' && (
                  <Button
                    size="sm"
                    variant="danger"
                    loading={busyId === issuer.id}
                    onClick={() => handleDbApproval(issuer, 'REJECTED')}
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </Button>
                )}
                {issuer.walletAddress && !issuer.onChain?.active && (
                  <Button
                    size="sm"
                    loading={busyId === issuer.id}
                    onClick={() => handleAuthorizeOnChain(issuer)}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Authorize On-Chain
                  </Button>
                )}
                {issuer.walletAddress && issuer.onChain?.active && (
                  <Button
                    size="sm"
                    variant="danger"
                    loading={busyId === issuer.id}
                    onClick={() => handleRevokeOnChain(issuer)}
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Revoke On-Chain
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
