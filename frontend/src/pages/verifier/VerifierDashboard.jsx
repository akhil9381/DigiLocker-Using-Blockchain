import { Link } from 'react-router-dom';
import { CheckSquare, ScrollText, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { WalletLinkCard } from '../../components/common/WalletLinkCard';

export function VerifierDashboard() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Verifier Console</h1>
        <p className="mt-1 text-sm text-slate-600">
          Welcome, {user?.fullName}. Verify Zero-Knowledge Proofs and consented document shares
          without collecting raw PII.
        </p>
      </div>

      <WalletLinkCard />

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <CheckSquare className="h-6 w-6 text-indigo-600" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">Verify ZKP Claims</h3>
          <p className="mt-1 text-xs text-slate-600">
            Groth16 proof verification + live on-chain revocation checks arrive in Phase 5.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <ShieldAlert className="h-6 w-6 text-indigo-600" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">Consented Shares</h3>
          <p className="mt-1 text-xs text-slate-600">
            Access time-bound, revocable user document shares in Phase 6.
          </p>
        </div>

        <Link
          to="/audit"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
        >
          <ScrollText className="h-6 w-6 text-indigo-600" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">Verification History</h3>
          <p className="mt-1 text-xs text-slate-600">
            Inspect your account activity and verification audit records.
          </p>
        </Link>
      </div>
    </div>
  );
}
