import { useCallback, useEffect, useState } from 'react';
import * as adminService from '../../services/admin.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import { formatDateTime, truncateAddress } from '../../utils/formatters';
import { StatusBadge } from '../../components/common/StatusBadge';

export function AdminMonitoringPage() {
  const [tab, setTab] = useState('credentials');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === 'credentials') {
        const res = await adminService.listCredentials({ limit: 25 });
        setItems(res.credentials);
      } else if (tab === 'transactions') {
        const res = await adminService.listTransactions({ limit: 25 });
        setItems(res.transactions);
      } else {
        const res = await adminService.listSuspiciousActivity({ limit: 25 });
        setItems(res.events);
      }
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load monitoring data'));
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Platform & Security Monitoring
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Real-time oversight of credentials, on-chain transactions, and failed security events.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 text-xs font-medium">
          {[
            { id: 'credentials', label: 'Credentials' },
            { id: 'transactions', label: 'Blockchain Txs' },
            { id: 'suspicious', label: 'Suspicious Failures' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1.5 ${
                tab === t.id ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading monitoring feed...</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No records found.</div>
        ) : tab === 'credentials' ? (
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Credential</th>
                <th className="px-4 py-3">Issuer</th>
                <th className="px-4 py-3">Holder</th>
                <th className="px-4 py-3">Commitment</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Issued</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((cred) => (
                <tr key={cred.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{cred.title}</p>
                    <p className="font-mono text-[11px] text-slate-500">{cred.credentialType}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{cred.issuerName}</td>
                  <td className="px-4 py-3 text-slate-600">{cred.subjectId?.email || '—'}</td>
                  <td className="px-4 py-3 font-mono text-slate-600">
                    {truncateAddress(cred.commitment, 8, 6)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={cred.status} />
                  </td>
                  <td className="px-4 py-3 text-slate-600">{formatDateTime(cred.issuedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">TxHash / Details</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                    {formatDateTime(ev.createdAt)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono font-medium text-slate-900">
                    {ev.action}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {ev.actorEmail || ev.metadata?.email || ev.actorRole}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-600">
                    {ev.txHash
                      ? truncateAddress(ev.txHash, 10, 8)
                      : JSON.stringify(ev.metadata || {})}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={ev.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
