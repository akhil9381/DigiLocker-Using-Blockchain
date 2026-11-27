import { Link } from 'react-router-dom';
import { Award, Ban, Building2, ScrollText } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { WalletLinkCard } from '../../components/common/WalletLinkCard';

export function IssuerDashboard() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Institution Issuer Console</h1>
        <p className="mt-1 text-sm text-slate-600">
          {user?.institutionName || 'Authorized Institution'} ·{' '}
          {user?.institutionRegistrationId || 'Pending on-chain issuer registration'}
        </p>
      </div>

      <WalletLinkCard />

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <Award className="h-6 w-6 text-indigo-600" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">Issue Credentials</h3>
          <p className="mt-1 text-xs text-slate-600">
            Anchor Poseidon credential commitments on Ethereum via `CredentialRegistry.sol` in Phase
            4.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <Ban className="h-6 w-6 text-rose-600" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">Revocation Control</h3>
          <p className="mt-1 text-xs text-slate-600">
            Instantly invalidate compromised credentials on-chain in Phase 4.
          </p>
        </div>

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
          Ensure your institutional Ethereum wallet is linked above before onboarding onto
          `IssuerRegistry.sol`.
        </span>
      </div>
    </div>
  );
}
