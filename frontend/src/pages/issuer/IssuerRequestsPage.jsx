import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  MessageSquareWarning,
  Search,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import * as documentRequestService from '../../services/documentRequest.service';
import * as credentialService from '../../services/credential.service';
import * as contractService from '../../services/contract.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import {
  CREDENTIAL_TYPES,
  CREDENTIAL_TYPE_LABELS,
  DOCUMENT_REQUEST_STATUS_LABELS,
  DOCUMENT_REQUEST_STATUS_LIST,
} from '../../utils/constants';
import { formatDateTime, truncateAddress } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { FileDropzone } from '../../components/common/FileDropzone';
import { Modal } from '../../components/common/Modal';
import { StatusBadge } from '../../components/common/StatusBadge';

function buildDefaultIssueAttributes(reqItem) {
  if (!reqItem) return {};
  const ids = reqItem.identificationDetails || {};
  const sup = reqItem.supportingInformation || {};
  const base = {};

  switch (reqItem.documentType) {
    case 'DEGREE_CERTIFICATE':
      if (sup.degree) base.degree = sup.branch ? `${sup.degree} ${sup.branch}` : sup.degree;
      if (sup.graduationYear) base.graduationYear = Number(sup.graduationYear);
      if (ids.rollNumber) base.rollNumber = ids.rollNumber;
      if (ids.registrationNumber) base.registrationNumber = ids.registrationNumber;
      break;
    case 'MARKSHEET':
      if (sup.program) base.degree = sup.program;
      if (sup.semester) base.semester = sup.semester;
      if (sup.examinationYear) base.graduationYear = Number(sup.examinationYear);
      if (ids.rollNumber) base.rollNumber = ids.rollNumber;
      break;
    case 'ENROLLMENT_CERTIFICATE':
      if (sup.program) base.program = sup.program;
      if (ids.enrollmentNumber) base.enrollmentNumber = ids.enrollmentNumber;
      if (sup.admissionYear) base.admissionYear = Number(sup.admissionYear);
      break;
    case 'IDENTITY_CARD':
      if (ids.documentReferenceNumber) base.documentNumber = ids.documentReferenceNumber;
      if (sup.birthYear) base.birthYear = Number(sup.birthYear);
      if (sup.nationality) base.nationality = sup.nationality;
      break;
    case 'AGE_VERIFICATION':
      base.fullName = reqItem.holder?.fullName || '';
      if (sup.birthYear) base.birthYear = Number(sup.birthYear);
      if (sup.country) base.country = sup.country;
      break;
    case 'EMPLOYMENT_PROOF':
      if (sup.employerName) base.employer = sup.employerName;
      if (sup.roleTitle) base.roleTitle = sup.roleTitle;
      if (sup.startYear) base.startYear = Number(sup.startYear);
      if (ids.employeeId) base.employeeId = ids.employeeId;
      break;
    case 'RESIDENCY_PROOF':
      if (sup.city) base.city = sup.city;
      if (sup.state) base.state = sup.state;
      if (sup.postalCode) base.postalCode = sup.postalCode;
      break;
    default:
      break;
  }

  return base;
}

export function IssuerRequestsPage() {
  const { user } = useAuth();
  const [requests, setRequests] = useState([]);
  const [stats, setStats] = useState(null);
  const [issuerStatus, setIssuerStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [banner, setBanner] = useState(null);

  // Review modal state
  const [reviewTarget, setReviewTarget] = useState(null);
  const [assignForm, setAssignForm] = useState({ name: '', email: '', roleTitle: 'Verification Officer' });
  const [checklist, setChecklist] = useState({
    recordsChecked: false,
    identityConfirmed: false,
    verifiedBy: '',
    notes: '',
  });
  const [issuerRemarks, setIssuerRemarks] = useState('');
  const [infoPrompt, setInfoPrompt] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState(null);

  // Issuance modal state
  const [issueTarget, setIssueTarget] = useState(null);
  const [issueTitle, setIssueTitle] = useState('');
  const [issueAttrs, setIssueAttrs] = useState({});
  const [issueExpiresAt, setIssueExpiresAt] = useState('');
  const [issueFile, setIssueFile] = useState(null);
  const [issueStep, setIssueStep] = useState(null);
  const [issuing, setIssuing] = useState(false);
  const [issueError, setIssueError] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = { limit: 30 };
      if (search.trim()) params.search = search.trim();
      if (statusFilter) params.status = statusFilter;
      if (typeFilter) params.documentType = typeFilter;

      const [listRes, statsRes, statusRes] = await Promise.all([
        documentRequestService.listDocumentRequests(params),
        documentRequestService.getRequestStats(),
        credentialService.getIssuerStatus(),
      ]);
      setRequests(listRes.requests);
      setStats(statsRes);
      setIssuerStatus(statusRes);
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to load incoming document requests'),
      });
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, typeFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openReviewModal(reqItem) {
    setReviewTarget(reqItem);
    setAssignForm(
      reqItem.assignedPersonnel
        ? {
            name: reqItem.assignedPersonnel.name,
            email: reqItem.assignedPersonnel.email,
            roleTitle: reqItem.assignedPersonnel.roleTitle || 'Verification Officer',
          }
        : {
            name: user?.fullName || '',
            email: user?.email || '',
            roleTitle: 'Registrar Officer',
          }
    );
    setChecklist({
      recordsChecked: Boolean(reqItem.verificationChecklist?.recordsChecked),
      identityConfirmed: Boolean(reqItem.verificationChecklist?.identityConfirmed),
      verifiedBy: reqItem.verificationChecklist?.verifiedBy || user?.fullName || '',
      notes: reqItem.verificationChecklist?.notes || '',
    });
    setIssuerRemarks(reqItem.issuerRemarks || '');
    setInfoPrompt(reqItem.additionalInfoRequested || '');
    setReviewError(null);
  }

  function openIssueModal(reqItem) {
    setIssueTarget(reqItem);
    const label = CREDENTIAL_TYPE_LABELS[reqItem.documentType] || reqItem.documentType;
    setIssueTitle(`${label} — ${reqItem.holder?.fullName || reqItem.requestId}`);
    setIssueAttrs(buildDefaultIssueAttributes(reqItem));
    setIssueExpiresAt('');
    setIssueFile(null);
    setIssueStep(null);
    setIssueError(null);
  }

  async function handleAssignOfficer(e) {
    e.preventDefault();
    if (!reviewTarget) return;
    setReviewError(null);
    setReviewBusy(true);
    try {
      const updated = await documentRequestService.assignPersonnel(reviewTarget.id, assignForm);
      setReviewTarget(updated);
      setBanner({
        type: 'success',
        message: `Assigned ${assignForm.name} to request ${updated.requestId}.`,
      });
      await loadData();
    } catch (err) {
      setReviewError(extractApiErrorMessage(err, 'Failed to assign officer'));
    } finally {
      setReviewBusy(false);
    }
  }

  async function handleStatusTransition(nextStatus) {
    if (!reviewTarget) return;
    setReviewError(null);
    setReviewBusy(true);
    try {
      const payload = {
        status: nextStatus,
        issuerRemarks: issuerRemarks.trim() || undefined,
        additionalInfoRequested:
          nextStatus === 'ADDITIONAL_INFO_REQUIRED' ? infoPrompt.trim() || undefined : undefined,
      };
      if (nextStatus === 'APPROVED') {
        payload.recordsChecked = checklist.recordsChecked;
        payload.identityConfirmed = checklist.identityConfirmed;
        payload.verifiedBy = checklist.verifiedBy.trim() || user?.fullName;
        payload.verificationNotes = checklist.notes.trim() || issuerRemarks.trim() || undefined;
      }

      const updated = await documentRequestService.reviewDocumentRequest(reviewTarget.id, payload);
      setReviewTarget(null);
      setBanner({
        type: 'success',
        message: `Updated ${updated.requestId} status to ${DOCUMENT_REQUEST_STATUS_LABELS[updated.status] || updated.status}.`,
      });
      await loadData();
    } catch (err) {
      setReviewError(extractApiErrorMessage(err, 'Failed to update review decision'));
    } finally {
      setReviewBusy(false);
    }
  }

  async function handleIssueCredentialSubmit(e) {
    e.preventDefault();
    if (!issueTarget) return;
    setIssueError(null);

    const credTemplate = CREDENTIAL_TYPES.find((t) => t.value === issueTarget.documentType);
    const parsedAttrs = { ...issueAttrs };
    if (credTemplate) {
      for (const field of credTemplate.fields) {
        const val = parsedAttrs[field.key];
        if (val === undefined || val === null || String(val).trim() === '') {
          setIssueError(`"${field.label}" is required for ${credTemplate.label}.`);
          return;
        }
        if (field.type === 'number') {
          const num = Number(val);
          if (Number.isNaN(num)) {
            setIssueError(`"${field.label}" must be a valid number.`);
            return;
          }
          parsedAttrs[field.key] = num;
        } else {
          parsedAttrs[field.key] = String(val).trim();
        }
      }
    }

    setIssuing(true);
    try {
      setIssueStep('1/4 Preparing commitment and EIP-191 signing payload...');
      const prepared = await documentRequestService.prepareRequestIssuance(issueTarget.id, {
        title: issueTitle.trim(),
        attributes: parsedAttrs,
        expiresAt: issueExpiresAt ? new Date(issueExpiresAt).toISOString() : undefined,
      });

      setIssueStep('2/4 Signing digital attestation in MetaMask...');
      const issuerSignature = await contractService.signCredentialMessage(prepared.signatureMessage);

      setIssueStep('3/4 Anchoring credential commitment on CredentialRegistry.sol...');
      const txHash = await contractService.issueCredentialOnChain({
        commitment: prepared.commitment,
        subjectHash: prepared.subjectHash,
        schemaHash: prepared.schemaHash,
        expiresAtUnix: prepared.expiresAtUnix,
      });

      setIssueStep('4/4 Encrypting certificate PDF (AES-256-GCM) & pinning to IPFS...');
      const result = await documentRequestService.finalizeRequestIssuance(
        issueTarget.id,
        {
          title: prepared.title,
          attributes: prepared.attributes,
          salt: prepared.salt,
          commitment: prepared.commitment,
          subjectHash: prepared.subjectHash,
          schemaHash: prepared.schemaHash,
          txHash,
          issuerSignature,
          expiresAt: issueExpiresAt ? new Date(issueExpiresAt).toISOString() : undefined,
        },
        issueFile
      );

      setIssueTarget(null);
      setBanner({
        type: 'success',
        message: `Issued "${result.credential.title}" for ${result.request.requestId} (tx: ${truncateAddress(result.credential.issuanceTxHash, 10, 8)}). Holder was notified and credential is live in their Vault.`,
      });
      await loadData();
    } catch (err) {
      setIssueError(extractApiErrorMessage(err, 'Failed to issue credential for request'));
    } finally {
      setIssuing(false);
      setIssueStep(null);
    }
  }

  const issueTemplate = issueTarget
    ? CREDENTIAL_TYPES.find((t) => t.value === issueTarget.documentType)
    : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Incoming Document Requests</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manually verify holder identification details against institutional records before approving
          and issuing digitally signed credentials.
        </p>
      </div>

      {!issuerStatus?.authorized && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Your institutional wallet is not currently authorized on{' '}
            <span className="font-mono">IssuerRegistry.sol</span>. Requests cannot be approved or
            issued until an Administrator authorizes your institution wallet.
          </span>
        </div>
      )}

      {stats && (
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <p className="text-[11px] font-medium text-slate-500">Pending</p>
            <p className="mt-1 text-xl font-bold text-amber-700">{stats.pending}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <p className="text-[11px] font-medium text-slate-500">Under Review</p>
            <p className="mt-1 text-xl font-bold text-sky-700">{stats.underReview}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <p className="text-[11px] font-medium text-slate-500">Info Requested</p>
            <p className="mt-1 text-xl font-bold text-orange-700">
              {stats.additionalInfoRequired}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <p className="text-[11px] font-medium text-slate-500">Ready to Issue</p>
            <p className="mt-1 text-xl font-bold text-indigo-700">{stats.approved}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <p className="text-[11px] font-medium text-slate-500">Issued</p>
            <p className="mt-1 text-xl font-bold text-emerald-700">{stats.issued}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <p className="text-[11px] font-medium text-slate-500">Rejected</p>
            <p className="mt-1 text-xl font-bold text-rose-700">{stats.rejected}</p>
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
            placeholder="Search by Request ID, Roll No, Student ID, or Registration No..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Document Types</option>
            {CREDENTIAL_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>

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
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading incoming requests...
        </div>
      ) : requests.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Clock className="mx-auto h-10 w-10 text-slate-400" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">
            No incoming document requests
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Requests submitted by holders selecting your institution will appear here for manual
            verification and credential issuance.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {requests.map((reqItem) => {
            const isEditable = !['ISSUED', 'REJECTED', 'CANCELLED'].includes(reqItem.status);
            const canIssue = reqItem.status === 'APPROVED' && issuerStatus?.authorized;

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
                      Holder: <strong>{reqItem.holder?.fullName}</strong> ({reqItem.holder?.email})
                      {reqItem.assignedPersonnel
                        ? ` · Assigned: ${reqItem.assignedPersonnel.name}`
                        : ''}
                    </p>
                  </div>

                  <div className="text-xs text-slate-500 sm:text-right">
                    <p>Submitted: {formatDateTime(reqItem.createdAt)}</p>
                    <p>Updated: {formatDateTime(reqItem.updatedAt)}</p>
                  </div>
                </div>

                <div className="mt-3 grid gap-2 rounded-lg bg-slate-50 p-3 text-xs sm:grid-cols-2">
                  <div>
                    <span className="font-semibold text-slate-700">Identification Details: </span>
                    <span className="font-mono text-slate-800">
                      {Object.entries(reqItem.identificationDetails || {})
                        .map(([k, v]) => `${k}=${v}`)
                        .join(' · ')}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-700">Supporting Info: </span>
                    <span className="text-slate-700">
                      {Object.entries(reqItem.supportingInformation || {})
                        .map(([k, v]) => `${k}: ${v}`)
                        .join(' · ')}
                    </span>
                  </div>
                </div>

                {reqItem.holderResponseNote && (
                  <p className="mt-2 rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-900">
                    <strong>Holder Clarification:</strong> {reqItem.holderResponseNote}
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                  <Button size="sm" variant="secondary" onClick={() => openReviewModal(reqItem)}>
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    {isEditable ? 'Verify & Review' : 'View Record'}
                  </Button>

                  {reqItem.status === 'APPROVED' && (
                    <Button
                      size="sm"
                      disabled={!canIssue}
                      onClick={() => openIssueModal(reqItem)}
                    >
                      <Award className="h-3.5 w-3.5" />
                      Generate & Issue Credential
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Review, Assign Personnel & Manual Verification Checklist Modal */}
      <Modal
        isOpen={Boolean(reviewTarget)}
        onClose={() => !reviewBusy && setReviewTarget(null)}
        title={reviewTarget ? `Review Request ${reviewTarget.requestId}` : 'Review Request'}
        subtitle={
          reviewTarget
            ? `${reviewTarget.holder?.fullName} (${reviewTarget.holder?.email}) · ${CREDENTIAL_TYPE_LABELS[reviewTarget.documentType]}`
            : ''
        }
      >
        {reviewTarget && (
          <div className="space-y-4 text-xs">
            {reviewError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
                {reviewError}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="font-semibold text-slate-800">Submitted Identifiers</p>
                <dl className="mt-2 space-y-1">
                  {Object.entries(reviewTarget.identificationDetails || {}).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2">
                      <dt className="text-slate-500">{k}</dt>
                      <dd className="font-mono text-slate-900">{String(v)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="font-semibold text-slate-800">Supporting Details</p>
                <dl className="mt-2 space-y-1">
                  {Object.entries(reviewTarget.supportingInformation || {}).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2">
                      <dt className="text-slate-500">{k}</dt>
                      <dd className="text-slate-900">{String(v)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>

            {reviewTarget.description && (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-slate-700">
                <strong>Holder Note:</strong> {reviewTarget.description}
              </p>
            )}

            {!['ISSUED', 'REJECTED', 'CANCELLED'].includes(reviewTarget.status) && (
              <>
                {/* Assign Officer */}
                <form
                  onSubmit={handleAssignOfficer}
                  className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3"
                >
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-slate-800">Assign Verification Officer</p>
                    {user?.authorizedPersonnel?.length > 0 && (
                      <select
                        onChange={(e) => {
                          const picked = user.authorizedPersonnel.find(
                            (p) => p.email === e.target.value
                          );
                          if (picked) {
                            setAssignForm({
                              name: picked.name,
                              email: picked.email,
                              roleTitle: picked.roleTitle || 'Verification Officer',
                            });
                          }
                        }}
                        defaultValue=""
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                      >
                        <option value="" disabled>
                          Quick pick roster officer...
                        </option>
                        {user.authorizedPersonnel.map((p) => (
                          <option key={p.email} value={p.email}>
                            {p.name} ({p.roleTitle})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <input
                      type="text"
                      required
                      value={assignForm.name}
                      onChange={(e) => setAssignForm((p) => ({ ...p, name: e.target.value }))}
                      placeholder="Officer name"
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="email"
                      required
                      value={assignForm.email}
                      onChange={(e) => setAssignForm((p) => ({ ...p, email: e.target.value }))}
                      placeholder="Officer email"
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <Button type="submit" size="sm" variant="secondary" loading={reviewBusy}>
                      <UserCheck className="h-3.5 w-3.5" />
                      Assign Officer
                    </Button>
                  </div>
                </form>

                {/* Manual Record Verification Checklist */}
                <div className="space-y-2 rounded-lg border border-indigo-200 bg-indigo-50/40 p-3">
                  <p className="font-semibold text-indigo-950">
                    Manual Institutional Verification Checklist (Required to Approve)
                  </p>
                  <label className="flex items-center gap-2 text-slate-800">
                    <input
                      type="checkbox"
                      checked={checklist.recordsChecked}
                      onChange={(e) =>
                        setChecklist((p) => ({ ...p, recordsChecked: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                    />
                    Verified roll / registration / ID details against official institution ledger.
                  </label>
                  <label className="flex items-center gap-2 text-slate-800">
                    <input
                      type="checkbox"
                      checked={checklist.identityConfirmed}
                      onChange={(e) =>
                        setChecklist((p) => ({ ...p, identityConfirmed: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                    />
                    Confirmed holder identity matches the DigiLocker account before issuance.
                  </label>
                </div>

                <div className="space-y-2">
                  <label className="block font-medium text-slate-700">
                    Issuer Remarks (visible to holder)
                  </label>
                  <textarea
                    rows={2}
                    value={issuerRemarks}
                    onChange={(e) => setIssuerRemarks(e.target.value)}
                    placeholder="Record verification note or rejection reason..."
                    className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block font-medium text-slate-700">
                    Additional Information Prompt (if requesting clarification)
                  </label>
                  <input
                    type="text"
                    value={infoPrompt}
                    onChange={(e) => setInfoPrompt(e.target.value)}
                    placeholder="e.g. Please clarify branch specialization or semester code..."
                    className="block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={reviewBusy}
                    onClick={() => handleStatusTransition('UNDER_REVIEW')}
                  >
                    Mark Under Review
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={reviewBusy}
                    onClick={() => handleStatusTransition('ADDITIONAL_INFO_REQUIRED')}
                  >
                    <MessageSquareWarning className="h-3.5 w-3.5" />
                    Request Info
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    disabled={reviewBusy}
                    onClick={() => handleStatusTransition('REJECTED')}
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={
                      reviewBusy ||
                      !issuerStatus?.authorized ||
                      !checklist.recordsChecked ||
                      !checklist.identityConfirmed
                    }
                    onClick={() => handleStatusTransition('APPROVED')}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve Request
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </Modal>

      {/* Sign, Encrypt, IPFS Pin & On-Chain Issue Modal */}
      <Modal
        isOpen={Boolean(issueTarget)}
        onClose={() => !issuing && setIssueTarget(null)}
        title={issueTarget ? `Issue Credential (${issueTarget.requestId})` : 'Issue Credential'}
        subtitle="Verify final claims, sign EIP-191 attestation & anchor on CredentialRegistry.sol."
      >
        {issueTarget && (
          <form onSubmit={handleIssueCredentialSubmit} className="space-y-4">
            {issueError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {issueError}
              </div>
            )}

            <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
              Issuing strictly to verified holder:{' '}
              <strong>
                {issueTarget.holder?.fullName} ({issueTarget.holder?.email})
              </strong>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Official Credential Title
              </label>
              <input
                type="text"
                required
                value={issueTitle}
                onChange={(e) => setIssueTitle(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {issueTemplate && (
              <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-2">
                {issueTemplate.fields.map((field) => (
                  <div key={field.key}>
                    <label className="block text-xs font-medium text-slate-700">
                      {field.label}
                    </label>
                    <input
                      type={field.type}
                      step={field.step}
                      required
                      value={issueAttrs[field.key] ?? ''}
                      onChange={(e) =>
                        setIssueAttrs((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      placeholder={field.placeholder}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Optional Expiry Date
                </label>
                <input
                  type="datetime-local"
                  value={issueExpiresAt}
                  onChange={(e) => setIssueExpiresAt(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Official Certificate Document (Optional — auto-generates signed PDF if omitted)
              </label>
              <FileDropzone file={issueFile} onFileSelect={setIssueFile} />
            </div>

            {issueStep && (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
                {issueStep}
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <Button
                type="button"
                variant="secondary"
                disabled={issuing}
                onClick={() => setIssueTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={issuing}>
                <FileCheck2 className="h-4 w-4" />
                Sign, Anchor & Issue Credential
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
