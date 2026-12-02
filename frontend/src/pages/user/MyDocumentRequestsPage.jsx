import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Clock,
  Eye,
  FilePlus2,
  FolderLock,
  MessageSquarePlus,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import * as documentRequestService from '../../services/documentRequest.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import {
  CREDENTIAL_TYPE_LABELS,
  DOCUMENT_REQUEST_STATUS_LABELS,
  DOCUMENT_REQUEST_STATUS_LIST,
  DOCUMENT_REQUEST_TEMPLATES,
} from '../../utils/constants';
import { formatDateTime, truncateAddress } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { StatusBadge } from '../../components/common/StatusBadge';

export function MyDocumentRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [banner, setBanner] = useState(null);

  // Detail modal
  const [detailTarget, setDetailTarget] = useState(null);

  // Cancel modal
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  // Additional info response modal
  const [respondTarget, setRespondTarget] = useState(null);
  const [editIds, setEditIds] = useState({});
  const [editSupport, setEditSupport] = useState({});
  const [responseNote, setResponseNote] = useState('');
  const [responding, setResponding] = useState(false);
  const [respondError, setRespondError] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = { limit: 30 };
      if (statusFilter) params.status = statusFilter;
      if (search.trim()) params.search = search.trim();

      const [listRes, statsRes] = await Promise.all([
        documentRequestService.listDocumentRequests(params),
        documentRequestService.getRequestStats(),
      ]);
      setRequests(listRes.requests);
      setStats(statsRes);
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to load document requests'),
      });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openRespondModal(reqItem) {
    setRespondTarget(reqItem);
    setEditIds({ ...(reqItem.identificationDetails || {}) });
    setEditSupport({ ...(reqItem.supportingInformation || {}) });
    setResponseNote('');
    setRespondError(null);
  }

  async function handleConfirmCancel(e) {
    e.preventDefault();
    if (!cancelTarget) return;
    setCancelling(true);
    setBanner(null);
    try {
      const updated = await documentRequestService.cancelDocumentRequest(cancelTarget.id, {
        reason: cancelReason.trim() || undefined,
      });
      setCancelTarget(null);
      setCancelReason('');
      setBanner({
        type: 'success',
        message: `Cancelled document request ${updated.requestId}.`,
      });
      await loadData();
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to cancel document request'),
      });
    } finally {
      setCancelling(false);
    }
  }

  async function handleSubmitResponse(e) {
    e.preventDefault();
    if (!respondTarget) return;
    setRespondError(null);

    if (responseNote.trim().length < 3) {
      setRespondError('Please provide a response note describing your corrections.');
      return;
    }

    setResponding(true);
    try {
      const updated = await documentRequestService.respondToAdditionalInfo(respondTarget.id, {
        identificationDetails: editIds,
        supportingInformation: editSupport,
        holderResponseNote: responseNote.trim(),
      });
      setRespondTarget(null);
      setBanner({
        type: 'success',
        message: `Updated details submitted for ${updated.requestId}. Status is now Under Review.`,
      });
      await loadData();
    } catch (err) {
      setRespondError(extractApiErrorMessage(err, 'Failed to submit updated information'));
    } finally {
      setResponding(false);
    }
  }

  const respondTemplate = respondTarget
    ? DOCUMENT_REQUEST_TEMPLATES[respondTarget.documentType]
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Document Requests</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track requests sent to authorized institutions, respond to clarification queries, and
            access issued credentials.
          </p>
        </div>

        <Link
          to="/user/request-documents"
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-500"
        >
          <FilePlus2 className="h-4 w-4" />
          New Request
        </Link>
      </div>

      {stats && (
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Total Requests</p>
            <p className="mt-1 text-xl font-bold text-slate-900">{stats.total}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <p className="text-xs font-medium text-slate-500">In Progress</p>
            <p className="mt-1 text-xl font-bold text-amber-700">
              {(stats.pending || 0) + (stats.underReview || 0) + (stats.approved || 0)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Action Needed</p>
            <p className="mt-1 text-xl font-bold text-orange-700">
              {stats.additionalInfoRequired || 0}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Issued Credentials</p>
            <p className="mt-1 text-xl font-bold text-emerald-700">{stats.issued || 0}</p>
          </div>
        </div>
      )}

      {banner && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>{banner.message}</span>
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Request ID (DOCREQ-...) or exact roll/reg number..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
        >
          <option value="">All Statuses</option>
          {DOCUMENT_REQUEST_STATUS_LIST.map((st) => (
            <option key={st} value={st}>
              {DOCUMENT_REQUEST_STATUS_LABELS[st]}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading your document requests...
        </div>
      ) : requests.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Clock className="mx-auto h-10 w-10 text-slate-400" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">No document requests found</h3>
          <p className="mt-1 text-sm text-slate-500">
            Request your official degree certificate, marksheet, or identity credential from a
            registered institution.
          </p>
          <Link
            to="/user/request-documents"
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            <FilePlus2 className="h-4 w-4" />
            Request Document
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {requests.map((reqItem) => {
            const canCancel =
              reqItem.status === 'PENDING' || reqItem.status === 'ADDITIONAL_INFO_REQUIRED';
            const canRespond = reqItem.status === 'ADDITIONAL_INFO_REQUIRED';

            return (
              <div
                key={reqItem.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-indigo-700">
                        {reqItem.requestId}
                      </span>
                      <StatusBadge
                        status={reqItem.status}
                        label={DOCUMENT_REQUEST_STATUS_LABELS[reqItem.status] || reqItem.status}
                      />
                    </div>
                    <h3 className="mt-1 text-base font-semibold text-slate-900">
                      {CREDENTIAL_TYPE_LABELS[reqItem.documentType] || reqItem.documentType}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Issuer:{' '}
                      <span className="font-medium text-slate-800">
                        {reqItem.issuer?.institutionName || reqItem.issuer?.fullName || 'Institution'}
                      </span>{' '}
                      · Category: {reqItem.documentCategory}
                      {reqItem.primaryIdentifierMasked
                        ? ` · Ref: ${reqItem.primaryIdentifierMasked}`
                        : ''}
                    </p>
                  </div>

                  <div className="text-xs text-slate-500 sm:text-right">
                    <p>Submitted: {formatDateTime(reqItem.createdAt)}</p>
                    <p>Updated: {formatDateTime(reqItem.updatedAt)}</p>
                  </div>
                </div>

                {reqItem.status === 'ADDITIONAL_INFO_REQUIRED' && reqItem.additionalInfoRequested && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-900">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
                    <div>
                      <span className="font-semibold">Issuer needs additional info: </span>
                      {reqItem.additionalInfoRequested}
                    </div>
                  </div>
                )}

                {reqItem.issuerRemarks && (
                  <div className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                    <span className="font-semibold text-slate-900">Issuer Remarks: </span>
                    {reqItem.issuerRemarks}
                  </div>
                )}

                {reqItem.issuedCredential && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span>
                        Issued Credential: <strong>{reqItem.issuedCredential.title}</strong> (Tx:{' '}
                        <span className="font-mono">
                          {truncateAddress(reqItem.issuedCredential.issuanceTxHash, 8, 6)}
                        </span>
                        )
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <Link
                        to="/user/documents"
                        className="inline-flex items-center gap-1 font-semibold text-emerald-900 underline"
                      >
                        <FolderLock className="h-3.5 w-3.5" />
                        Vault File
                      </Link>
                      <Link
                        to="/user/credentials"
                        className="inline-flex items-center gap-1 font-semibold text-emerald-900 underline"
                      >
                        <Award className="h-3.5 w-3.5" />
                        Credential & ZKP
                      </Link>
                    </div>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setDetailTarget(reqItem)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Details & Progress
                  </Button>

                  {canRespond && (
                    <Button size="sm" onClick={() => openRespondModal(reqItem)}>
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                      Resubmit Details
                    </Button>
                  )}

                  {canCancel && (
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        setCancelTarget(reqItem);
                        setCancelReason('');
                      }}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Cancel Request
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Details & Status Timeline Modal */}
      <Modal
        isOpen={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget ? `Request ${detailTarget.requestId}` : 'Request Details'}
        subtitle={
          detailTarget
            ? `${CREDENTIAL_TYPE_LABELS[detailTarget.documentType] || detailTarget.documentType} · ${detailTarget.issuer?.institutionName || ''}`
            : ''
        }
      >
        {detailTarget && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3">
              <StatusBadge
                status={detailTarget.status}
                label={DOCUMENT_REQUEST_STATUS_LABELS[detailTarget.status] || detailTarget.status}
              />
              {detailTarget.assignedPersonnel && (
                <span className="text-slate-600">
                  Officer: <strong>{detailTarget.assignedPersonnel.name}</strong> (
                  {detailTarget.assignedPersonnel.roleTitle})
                </span>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="font-semibold text-slate-800">Identification Details</p>
                <dl className="mt-2 space-y-1">
                  {Object.entries(detailTarget.identificationDetails || {}).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2">
                      <dt className="text-slate-500">{k}</dt>
                      <dd className="font-mono text-slate-900">{String(v)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="font-semibold text-slate-800">Supporting Information</p>
                <dl className="mt-2 space-y-1">
                  {Object.entries(detailTarget.supportingInformation || {}).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2">
                      <dt className="text-slate-500">{k}</dt>
                      <dd className="text-slate-900">{String(v)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>

            <div>
              <p className="font-semibold text-slate-800">Request Progress Timeline</p>
              <ol className="mt-2 space-y-2 border-l-2 border-indigo-100 pl-3">
                {(detailTarget.statusHistory || []).map((entry, idx) => (
                  <li key={`${entry.status}-${idx}`} className="space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge
                        status={entry.status}
                        label={DOCUMENT_REQUEST_STATUS_LABELS[entry.status] || entry.status}
                      />
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(entry.timestamp)}
                      </span>
                    </div>
                    {entry.remark && <p className="text-slate-600">{entry.remark}</p>}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </Modal>

      {/* Cancel Request Modal */}
      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => !cancelling && setCancelTarget(null)}
        title={`Cancel Request ${cancelTarget?.requestId || ''}`}
        subtitle="The issuing institution will be notified that you withdrew this request."
      >
        <form onSubmit={handleConfirmCancel} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Cancellation Reason (Optional)
            </label>
            <textarea
              rows={2}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g. Entered incorrect graduation year..."
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={cancelling}
              onClick={() => setCancelTarget(null)}
            >
              Keep Request
            </Button>
            <Button type="submit" variant="danger" loading={cancelling}>
              Confirm Cancel
            </Button>
          </div>
        </form>
      </Modal>

      {/* Respond / Resubmit Additional Info Modal */}
      <Modal
        isOpen={Boolean(respondTarget)}
        onClose={() => !responding && setRespondTarget(null)}
        title={`Respond to ${respondTarget?.requestId || ''}`}
        subtitle="Update requested identification or supporting details and send back for issuer verification."
      >
        {respondTarget && (
          <form onSubmit={handleSubmitResponse} className="space-y-4">
            {respondError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {respondError}
              </div>
            )}

            {respondTarget.additionalInfoRequested && (
              <div className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-900">
                <strong>Issuer Asked:</strong> {respondTarget.additionalInfoRequested}
              </div>
            )}

            {respondTemplate && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  {respondTemplate.identificationFields.map((field) => (
                    <div key={field.key}>
                      <label className="block text-xs font-medium text-slate-700">
                        {field.label}
                      </label>
                      <input
                        type="text"
                        value={editIds[field.key] ?? ''}
                        onChange={(e) =>
                          setEditIds((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {respondTemplate.supportingFields.map((field) => (
                    <div key={field.key}>
                      <label className="block text-xs font-medium text-slate-700">
                        {field.label}
                      </label>
                      <input
                        type={field.type || 'text'}
                        value={editSupport[field.key] ?? ''}
                        onChange={(e) =>
                          setEditSupport((prev) => ({
                            ...prev,
                            [field.key]:
                              field.type === 'number' && e.target.value !== ''
                                ? Number(e.target.value)
                                : e.target.value,
                          }))
                        }
                        className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Response Note to Issuer <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={2}
                required
                value={responseNote}
                onChange={(e) => setResponseNote(e.target.value)}
                placeholder="Explain the updated details submitted..."
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={responding}
                onClick={() => setRespondTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={responding}>
                Resubmit to Issuer
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
