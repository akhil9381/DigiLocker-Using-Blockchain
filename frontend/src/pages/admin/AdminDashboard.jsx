import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Award,
  Building2,
  FileLock2,
  Server,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import * as adminService from '../../services/admin.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import { StatusBadge } from '../../components/common/StatusBadge';
import { WalletLinkCard } from '../../components/common/WalletLinkCard';

export function AdminDashboard() {
  const [analytics, setAnalytics] = useState(null);
  const [systemConfig, setSystemConfig] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.all([adminService.getAnalytics(), adminService.getSystemConfig()])
      .then(([a, cfg]) => {
        if (!active) return;
        setAnalytics(a);
        setSystemConfig(cfg);
      })
      .catch((err) => {
        if (active) setError(extractApiErrorMessage(err, 'Failed to load administrator overview'));
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Platform Administrator Console</h1>
        <p className="mt-1 text-sm text-slate-600">
          Govern issuer onboarding, monitor credential & blockchain transactions, manage accounts,
          and inspect suspicious activity.
        </p>
      </div>

      <WalletLinkCard />

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {analytics && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Registered Accounts</span>
              <Users className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">{analytics.users.total}</p>
            <p className="mt-1 text-[11px] text-slate-500">
              {analytics.users.citizens} citizens · {analytics.users.issuers} issuers ·{' '}
              {analytics.users.verifiers} verifiers
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Pending Issuer Approvals</span>
              <Building2 className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-amber-700">
              {analytics.issuerApprovals.pending}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {analytics.issuerApprovals.approved} approved · {analytics.issuerApprovals.rejected}{' '}
              rejected
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Issued Credentials</span>
              <Award className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">{analytics.credentials.total}</p>
            <p className="mt-1 text-[11px] text-slate-500">
              {analytics.credentials.active} active · {analytics.credentials.revoked} revoked
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Failures (Last 24h)</span>
              <ShieldAlert className="h-4 w-4 text-rose-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-rose-700">
              {analytics.security.suspiciousFailures24h}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {analytics.zkpVerifications.valid}/{analytics.zkpVerifications.total} ZKP proofs
              valid
            </p>
          </div>
        </div>
      )}

      {analytics && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Link
            to="/admin/issuers"
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
          >
            <Building2 className="h-6 w-6 text-indigo-600" />
            <h3 className="mt-3 text-base font-semibold text-slate-900">Issuer Governance</h3>
            <p className="mt-1 text-xs text-slate-600">
              Approve pending institutions and authorize or suspend wallets on{' '}
              <span className="font-mono">IssuerRegistry.sol</span>.
            </p>
          </Link>

          <Link
            to="/admin/users"
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
          >
            <Users className="h-6 w-6 text-indigo-600" />
            <h3 className="mt-3 text-base font-semibold text-slate-900">Users & Verifiers</h3>
            <p className="mt-1 text-xs text-slate-600">
              Inspect registered accounts and activate or deactivate platform access.
            </p>
          </Link>

          <Link
            to="/admin/monitoring"
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
          >
            <Activity className="h-6 w-6 text-indigo-600" />
            <h3 className="mt-3 text-base font-semibold text-slate-900">
              Security & Chain Monitor
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Review credential statuses, blockchain txHashes, and suspicious failure alerts.
            </p>
          </Link>
        </div>
      )}

      {systemConfig && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <Server className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">
              Platform Infrastructure Status
            </h2>
          </div>

          <div className="mt-4 grid gap-4 text-xs sm:grid-cols-3">
            <div className="rounded-lg bg-slate-50 p-3">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-600">Blockchain RPC</span>
                <StatusBadge
                  status={systemConfig.blockchain?.connected ? 'VERIFIED' : 'FAILURE'}
                  label={systemConfig.blockchain?.connected ? 'Connected' : 'Unreachable'}
                />
              </div>
              <p className="mt-1 font-mono text-slate-700">
                Network: {systemConfig.blockchain?.network} (Block{' '}
                {systemConfig.blockchain?.blockNumber ?? '—'})
              </p>
            </div>

            <div className="rounded-lg bg-slate-50 p-3">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-600">Kubo IPFS Node</span>
                <StatusBadge
                  status={systemConfig.ipfs?.connected ? 'VERIFIED' : 'FAILURE'}
                  label={systemConfig.ipfs?.connected ? 'Connected' : 'Offline'}
                />
              </div>
              <p className="mt-1 font-mono text-slate-700">{systemConfig.ipfs?.apiUrl}</p>
            </div>

            <div className="rounded-lg bg-slate-50 p-3">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-600">ZKP Circuits Ready</span>
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-1 text-slate-700">
                {systemConfig.circuits.filter((c) => c.verificationKeyReady).length} /{' '}
                {systemConfig.circuits.length} Groth16 keys loaded
              </p>
            </div>
          </div>

          {analytics && (
            <p className="mt-3 flex items-center gap-2 text-xs text-slate-500">
              <FileLock2 className="h-4 w-4 text-slate-400" />
              Vault storage: {analytics.documents.active} active encrypted documents (
              {analytics.documents.anchoredOnChain} anchored on Ethereum).
            </p>
          )}
        </div>
      )}
    </div>
  );
}
