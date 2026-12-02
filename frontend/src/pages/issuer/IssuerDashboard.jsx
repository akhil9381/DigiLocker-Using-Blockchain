import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Ban, Building2, CheckCircle2, ClipboardCheck, ScrollText, XCircle } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import * as credentialService from '../../services/credential.service';
import * as documentRequestService from '../../services/documentRequest.service';
import { CREDENTIAL_TYPE_LABELS } from '../../utils/constants';
import { StatusBadge } from '../../components/common/StatusBadge';
import { WalletLinkCard } from '../../components/common/WalletLinkCard';

export function IssuerDashboard() {
  const { user } = useAuth();
  const [analytics, setAnalytics] = useState(null);
  const [requestStats, setRequestStats] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      credentialService.getIssuerAnalytics(),
      documentRequestService.getRequestStats(),
    ]).then(([credRes, reqRes]) => {
      if (!active) return;
      if (credRes.status === 'fulfilled') setAnalytics(credRes.value);
      if (reqRes.status === 'fulfilled') setRequestStats(reqRes.value);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Institution Issuer Console</h1>
          <p className="mt-1 text-sm text-slate-600">
            {user?.institutionName || 'Authorized Institution'} ·{' '}
            {user?.institutionRegistrationId || 'Institution Portal'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusBadge
            status={analytics?.approvalStatus || user?.issuerApprovalStatus || 'PENDING'}
            label={`Admin Approval: ${analytics?.approvalStatus || user?.issuerApprovalStatus || 'PENDING'}`}
          />
          <StatusBadge
            status={analytics?.onChainAuthorized ? 'VERIFIED' : 'PENDING'}
            label={analytics?.onChainAuthorized ? 'On-Chain Authorized' : 'Not On-Chain'}
          />
        </div>
      </div>

      <WalletLinkCard />

      {analytics && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Total Issued</span>
              <Award className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">{analytics.totalIssued}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Active Credentials</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-700">{analytics.activeCount}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Revoked Credentials</span>
              <XCircle className="h-4 w-4 text-rose-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-rose-700">{analytics.revokedCount}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Expired Credentials</span>
              <Ban className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-amber-700">{analytics.expiredCount}</p>
          </div>
        </div>
      )}

      {analytics && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Issuance Breakdown by Type</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(analytics.byType || {}).map(([type, count]) => (
              <div
                key={type}
                className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
              >
                <span className="text-slate-600">{CREDENTIAL_TYPE_LABELS[type] || type}</span>
                <span className="font-semibold text-slate-900">{count}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {requestStats && (
        <div className="rounded-xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-white to-sky-50 p-5 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Incoming Holder Document Requests
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                {requestStats.pending} pending · {requestStats.underReview} under review ·{' '}
                {requestStats.approved} ready for credential issuance · {requestStats.issued} issued
              </p>
            </div>
            <Link
              to="/issuer/requests"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-500"
            >
              <ClipboardCheck className="h-4 w-4" />
              Review Incoming Requests
            </Link>
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Link
          to="/issuer/requests"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
        >
          <ClipboardCheck className="h-6 w-6 text-indigo-600" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">Incoming Requests</h3>
          <p className="mt-1 text-xs text-slate-600">
            Verify holder records, request info, approve, and issue signed credentials.
          </p>
        </Link>

        <Link
          to="/issuer/credentials"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
        >
          <Award className="h-6 w-6 text-indigo-600" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">Issue & Bulk Issue</h3>
          <p className="mt-1 text-xs text-slate-600">
            Search students, sign credentials digitally, attach PDFs, or issue batches on-chain.
          </p>
        </Link>

        <Link
          to="/issuer/credentials"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-rose-300"
        >
          <Ban className="h-6 w-6 text-rose-600" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">Revocation Control</h3>
          <p className="mt-1 text-xs text-slate-600">
            Instantly invalidate issued credentials on-chain and notify holders.
          </p>
        </Link>

        <Link
          to="/audit"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
        >
          <ScrollText className="h-6 w-6 text-indigo-600" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">Issuance Audit Log</h3>
          <p className="mt-1 text-xs text-slate-600">
            Inspect institution login, wallet verification, and issuance events.
          </p>
        </Link>
      </div>

      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-700">
        <Building2 className="h-5 w-5 shrink-0 text-indigo-600" />
        <span>
          Link your institutional wallet above and await Administrator authorization on{' '}
          <span className="font-mono">IssuerRegistry.sol</span> before issuing credentials.
        </span>
      </div>
    </div>
  );
}
