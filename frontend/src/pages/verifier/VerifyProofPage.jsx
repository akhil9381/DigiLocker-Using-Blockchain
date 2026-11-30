import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import * as zkpService from '../../services/zkp.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import { formatDateTime, truncateAddress } from '../../utils/formatters';
import { StatusBadge } from '../../components/common/StatusBadge';
import { ProofVerifierPanel } from '../../components/zkp/ProofVerifierPanel';

export function VerifyProofPage() {
  const [verifications, setVerifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await zkpService.getVerificationHistory({ page: 1, limit: 15 });
      setVerifications(res.verifications);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load verification history'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  async function handleDownloadReport(verificationId) {
    try {
      const report = await zkpService.getVerificationReport(verificationId);
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      try {
        const a = document.createElement('a');
        a.href = url;
        a.download = `verification-report-${verificationId}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch {
      // Ignore transient error
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">ZKP Verification Console</h1>
        <p className="mt-1 text-sm text-slate-600">
          Verify privacy-preserving Groth16 proofs against live blockchain revocation state and
          download compliance reports.
        </p>
      </div>

      <ProofVerifierPanel onVerified={() => loadHistory()} />

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">Recent Verification History</h2>
          <button
            type="button"
            onClick={loadHistory}
            className="text-xs font-medium text-indigo-600 hover:text-indigo-500"
          >
            Refresh
          </button>
        </div>

        {error && (
          <p className="m-4 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>
        )}

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Circuit</th>
                <th className="px-4 py-3">Commitment</th>
                <th className="px-4 py-3">Verdict</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Report</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                    Loading verification history...
                  </td>
                </tr>
              ) : verifications.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                    No proofs verified yet.
                  </td>
                </tr>
              ) : (
                verifications.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {formatDateTime(item.createdAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-medium text-slate-900">
                      {item.circuitName}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-600">
                      {truncateAddress(item.credentialCommitment, 8, 6)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <StatusBadge
                        status={item.verdict === 'VALID' ? 'VERIFIED' : 'FAILURE'}
                        label={item.verdict}
                      />
                    </td>
                    <td className="px-4 py-3 text-slate-600">{item.reason}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleDownloadReport(item.id)}
                        className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:text-indigo-500"
                      >
                        <Download className="h-3.5 w-3.5" />
                        JSON
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
