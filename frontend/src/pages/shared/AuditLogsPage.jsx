import { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import * as auditService from '../../services/audit.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import { ROLES } from '../../utils/constants';
import { formatDateTime, truncateAddress } from '../../utils/formatters';
import { AuditLogTable } from '../../components/audit/AuditLogTable';
import { Button } from '../../components/common/Button';
import { StatusBadge } from '../../components/common/StatusBadge';

export function AuditLogsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === ROLES.ADMIN;

  const [activeTab, setActiveTab] = useState('audit');
  const [scopeAll, setScopeAll] = useState(isAdmin);
  const [filters, setFilters] = useState({ page: 1, limit: 15, action: '', status: '' });
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [verifPage, setVerifPage] = useState(1);
  const [verifications, setVerifications] = useState([]);
  const [verifPagination, setVerifPagination] = useState(null);
  const [verifLoading, setVerifLoading] = useState(false);

  useEffect(() => {
    if (activeTab !== 'audit') return undefined;
    let active = true;

    async function fetchLogs() {
      setLoading(true);
      setError(null);
      try {
        const params = { page: filters.page, limit: filters.limit };
        if (filters.action.trim()) params.action = filters.action.trim();
        if (filters.status) params.status = filters.status;

        const fetcher =
          isAdmin && scopeAll ? auditService.getPlatformAuditLogs : auditService.getAuditLogs;
        const result = await fetcher(params);
        if (active) {
          setLogs(result.logs);
          setPagination(result.pagination);
        }
      } catch (err) {
        if (active) setError(extractApiErrorMessage(err, 'Unable to load audit logs'));
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchLogs();
    return () => {
      active = false;
    };
  }, [activeTab, filters, isAdmin, scopeAll]);

  useEffect(() => {
    if (activeTab !== 'verifications') return undefined;
    let active = true;

    async function fetchVerifications() {
      setVerifLoading(true);
      setError(null);
      try {
        const res = await auditService.getVerificationHistory({ page: verifPage, limit: 15 });
        if (active) {
          setVerifications(res.verifications);
          setVerifPagination(res.pagination);
        }
      } catch (err) {
        if (active) setError(extractApiErrorMessage(err, 'Unable to load verification history'));
      } finally {
        if (active) setVerifLoading(false);
      }
    }

    fetchVerifications();
    return () => {
      active = false;
    };
  }, [activeTab, verifPage]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Audit & Verification History</h1>
          <p className="mt-1 text-sm text-slate-600">
            {activeTab === 'verifications'
              ? 'Zero-Knowledge Proof verification verdicts scoped to your role.'
              : isAdmin && scopeAll
                ? 'Platform-wide audit events across all roles.'
                : 'Audit trail scoped strictly to your authenticated account.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('audit')}
              className={`rounded-md px-3 py-1.5 ${
                activeTab === 'audit'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Activity Audit Trail
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('verifications')}
              className={`rounded-md px-3 py-1.5 ${
                activeTab === 'verifications'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ZKP Verifications
            </button>
          </div>

          {activeTab === 'audit' && isAdmin && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 text-xs font-medium">
              <button
                type="button"
                onClick={() => {
                  setScopeAll(true);
                  setFilters((f) => ({ ...f, page: 1 }));
                }}
                className={`rounded-md px-3 py-1.5 ${
                  scopeAll ? 'bg-slate-800 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Platform Wide
              </button>
              <button
                type="button"
                onClick={() => {
                  setScopeAll(false);
                  setFilters((f) => ({ ...f, page: 1 }));
                }}
                className={`rounded-md px-3 py-1.5 ${
                  !scopeAll ? 'bg-slate-800 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                My Logs
              </button>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {activeTab === 'audit' ? (
        <AuditLogTable
          logs={logs}
          pagination={pagination}
          loading={loading}
          filters={filters}
          onFilterChange={setFilters}
          onPageChange={(nextPage) => setFilters((prev) => ({ ...prev, page: nextPage }))}
          showActor={isAdmin && scopeAll}
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Circuit</th>
                  <th className="px-4 py-3">Commitment</th>
                  <th className="px-4 py-3">Verifier</th>
                  <th className="px-4 py-3">Verdict</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {verifLoading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Loading verification history...
                    </td>
                  </tr>
                ) : verifications.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No ZKP verification events recorded yet.
                    </td>
                  </tr>
                ) : (
                  verifications.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        {formatDateTime(item.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono font-medium text-slate-900">
                        {item.circuitName}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-600">
                        {truncateAddress(item.credentialCommitment, 8, 6)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        {item.verifierId?.email || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <StatusBadge
                          status={item.verdict === 'VALID' ? 'VERIFIED' : 'FAILURE'}
                          label={item.verdict}
                        />
                      </td>
                      <td className="px-4 py-3 text-slate-600">{item.reason}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {verifPagination && (
            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
              <span>
                Page {verifPagination.page} of {verifPagination.totalPages} ({verifPagination.total}{' '}
                records)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={verifPagination.page <= 1}
                  onClick={() => setVerifPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={verifPagination.page >= verifPagination.totalPages}
                  onClick={() => setVerifPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
