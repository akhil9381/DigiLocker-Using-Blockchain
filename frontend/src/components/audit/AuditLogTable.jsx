import { formatDateTime, truncateAddress } from '../../utils/formatters';
import { Button } from '../common/Button';
import { StatusBadge } from '../common/StatusBadge';

export function AuditLogTable({
  logs = [],
  pagination,
  loading = false,
  filters = {},
  onFilterChange,
  onPageChange,
  showActor = false,
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Activity & Verification Trail</h2>
          <p className="text-xs text-slate-500">
            Immutable chronological audit records of authentication, document, and proof events.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={filters.action || ''}
            onChange={(e) => onFilterChange?.({ ...filters, action: e.target.value, page: 1 })}
            placeholder="Filter action (e.g. AUTH_LOGIN)"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
          />
          <select
            value={filters.status || ''}
            onChange={(e) => onFilterChange?.({ ...filters, status: e.target.value, page: 1 })}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All statuses</option>
            <option value="SUCCESS">Success</option>
            <option value="FAILURE">Failure</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Resource</th>
              {showActor && <th className="px-4 py-3">Actor</th>}
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Tx Hash</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {loading ? (
              <tr>
                <td colSpan={showActor ? 6 : 5} className="px-4 py-8 text-center text-slate-500">
                  Loading audit logs...
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={showActor ? 6 : 5} className="px-4 py-8 text-center text-slate-500">
                  No audit records match the current filters.
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                    {formatDateTime(log.createdAt)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-medium text-slate-900">
                    {log.action}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                    {log.resourceType}
                    {log.resourceId ? (
                      <span className="ml-1 font-mono text-slate-400">
                        ({truncateAddress(log.resourceId, 6, 4)})
                      </span>
                    ) : null}
                  </td>
                  {showActor && (
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                      <span>{log.actorEmail || 'Anonymous'}</span>
                      <span className="ml-2">
                        <StatusBadge status={log.actorRole} />
                      </span>
                    </td>
                  )}
                  <td className="whitespace-nowrap px-4 py-3">
                    <StatusBadge status={log.status} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-500">
                    {log.txHash ? truncateAddress(log.txHash, 8, 6) : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {pagination && (
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} records)
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange?.(pagination.page - 1)}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => onPageChange?.(pagination.page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
