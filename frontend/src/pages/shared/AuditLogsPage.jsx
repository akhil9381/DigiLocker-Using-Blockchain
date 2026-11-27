import { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import * as auditService from '../../services/audit.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import { ROLES } from '../../utils/constants';
import { AuditLogTable } from '../../components/audit/AuditLogTable';

export function AuditLogsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === ROLES.ADMIN;

  const [scopeAll, setScopeAll] = useState(isAdmin);
  const [filters, setFilters] = useState({ page: 1, limit: 15, action: '', status: '' });
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;

    async function fetchLogs() {
      setLoading(true);
      setError(null);
      try {
        const params = {
          page: filters.page,
          limit: filters.limit,
        };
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
        if (active) {
          setError(extractApiErrorMessage(err, 'Unable to load audit logs'));
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchLogs();
    return () => {
      active = false;
    };
  }, [filters, isAdmin, scopeAll]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Audit Logs</h1>
          <p className="mt-1 text-sm text-slate-600">
            {isAdmin && scopeAll
              ? 'Platform-wide audit events across all roles.'
              : 'Audit trail scoped strictly to your authenticated account.'}
          </p>
        </div>

        {isAdmin && (
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setScopeAll(true);
                setFilters((f) => ({ ...f, page: 1 }));
              }}
              className={`rounded-md px-3 py-1.5 ${
                scopeAll ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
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
                !scopeAll ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              My Logs
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <AuditLogTable
        logs={logs}
        pagination={pagination}
        loading={loading}
        filters={filters}
        onFilterChange={setFilters}
        onPageChange={(nextPage) => setFilters((prev) => ({ ...prev, page: nextPage }))}
        showActor={isAdmin && scopeAll}
      />
    </div>
  );
}
