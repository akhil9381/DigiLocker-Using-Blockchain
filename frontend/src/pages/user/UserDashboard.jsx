import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileLock2, KeyRound, ScrollText, Shield } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import * as documentService from '../../services/document.service';
import { WalletLinkCard } from '../../components/common/WalletLinkCard';

export function UserDashboard() {
  const { user } = useAuth();
  const [docCount, setDocCount] = useState(null);

  useEffect(() => {
    let active = true;
    documentService
      .listDocuments({ limit: 1 })
      .then((res) => {
        if (active) setDocCount(res.pagination?.total ?? 0);
      })
      .catch(() => {
        if (active) setDocCount(null);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Citizen Vault Dashboard</h1>
        <p className="mt-1 text-sm text-slate-600">
          Welcome, {user?.fullName}. Manage your encrypted identity documents, credentials, and
          privacy-preserving proofs.
        </p>
      </div>

      <WalletLinkCard />

      <div className="grid gap-4 md:grid-cols-3">
        <Link
          to="/user/documents"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
        >
          <div className="flex items-center justify-between">
            <FileLock2 className="h-6 w-6 text-indigo-600" />
            {docCount !== null && (
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                {docCount} stored
              </span>
            )}
          </div>
          <h3 className="mt-3 text-base font-semibold text-slate-900">Encrypted Documents</h3>
          <p className="mt-1 text-xs text-slate-600">
            Upload, decrypt, and verify AES-256-GCM documents pinned on IPFS.
          </p>
        </Link>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <KeyRound className="h-6 w-6 text-indigo-600" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">ZKP Credentials</h3>
          <p className="mt-1 text-xs text-slate-600">
            Browser-side Groth16 proof generation and credential wallet arrive in Phases 4 & 5.
          </p>
        </div>

        <Link
          to="/audit"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
        >
          <ScrollText className="h-6 w-6 text-indigo-600" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">Your Audit Trail</h3>
          <p className="mt-1 text-xs text-slate-600">
            Review login, document vault, wallet linking, and verification history.
          </p>
        </Link>
      </div>

      <div className="flex items-center gap-3 rounded-xl border border-indigo-100 bg-indigo-50/70 p-4 text-xs text-indigo-900">
        <Shield className="h-5 w-5 shrink-0 text-indigo-600" />
        <span>
          Your session is authenticated with RBAC (<span className="font-mono">{user?.role}</span>
          ), and account actions are recorded in the audit log.
        </span>
      </div>
    </div>
  );
}
