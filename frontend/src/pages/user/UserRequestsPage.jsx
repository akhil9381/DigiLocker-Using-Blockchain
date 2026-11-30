import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, ShieldCheck, XCircle } from 'lucide-react';
import * as verificationRequestService from '../../services/verificationRequest.service';
import * as documentService from '../../services/document.service';
import * as credentialService from '../../services/credential.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import { useZkpProver } from '../../hooks/useZkpProver';
import { formatDateTime } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { StatusBadge } from '../../components/common/StatusBadge';

export function UserRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [banner, setBanner] = useState(null);

  // Approve modal state
  const [approveTarget, setApproveTarget] = useState(null);
  const [options, setOptions] = useState([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [expiresInHours, setExpiresInHours] = useState('24');
  const [approving, setApproving] = useState(false);
  const [approveError, setApproveError] = useState(null);

  // Reject modal state
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejecting, setRejecting] = useState(false);

  const {
    generateAgeProof,
    generateGraduationYearProof,
    generateCgpaProof,
    generateDegreeProof,
  } = useZkpProver();

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const params = { limit: 30 };
      if (statusFilter) params.status = statusFilter;
      const res = await verificationRequestService.listVerificationRequests(params);
      setRequests(res.requests);
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to load verification requests'),
      });
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  async function openApproveModal(reqItem) {
    setApproveTarget(reqItem);
    setSelectedId('');
    setApproveError(null);
    setLoadingOptions(true);
    try {
      if (reqItem.requestedType === 'DOCUMENT') {
        const res = await documentService.listDocuments({ limit: 50 });
        setOptions(res.documents);
        if (res.documents[0]) setSelectedId(res.documents[0].id);
      } else {
        const res = await credentialService.listCredentials({ status: 'ACTIVE', limit: 50 });
        const creds = res.credentials.filter((c) => {
          if (reqItem.requestedType === 'ZKP_AGE') return c.credentialType === 'AGE_VERIFICATION';
          if (reqItem.requestedType.startsWith('ZKP_')) {
            return c.credentialType === 'DEGREE_CERTIFICATE' || c.credentialType === 'MARKSHEET';
          }
          return true;
        });
        setOptions(creds);
        if (creds[0]) setSelectedId(creds[0].id);
      }
    } catch (err) {
      setApproveError(extractApiErrorMessage(err, 'Unable to load eligible vault items'));
      setOptions([]);
    } finally {
      setLoadingOptions(false);
    }
  }

  async function handleConfirmApprove(e) {
    e.preventDefault();
    if (!approveTarget || !selectedId) return;
    setApproveError(null);
    setApproving(true);

    try {
      if (approveTarget.requestedType === 'DOCUMENT') {
        await verificationRequestService.approveVerificationRequest(approveTarget.id, {
          documentId: selectedId,
          expiresInHours: Number(expiresInHours),
        });
      } else if (approveTarget.requestedType === 'CREDENTIAL') {
        await verificationRequestService.approveVerificationRequest(approveTarget.id, {
          credentialId: selectedId,
          allowedAttributes: approveTarget.requestedAttributes || [],
          expiresInHours: Number(expiresInHours),
        });
      } else {
        const detail = await credentialService.getCredential(selectedId);
        const claims = detail.claims;
        const nonce = approveTarget.verifierNonce;
        const params = approveTarget.zkpParameters || {};

        let bundle;
        if (approveTarget.requestedType === 'ZKP_AGE') {
          bundle = await generateAgeProof({ claims, minAge: Number(params.minAge || 18) });
        } else if (approveTarget.requestedType === 'ZKP_GRADUATION_YEAR') {
          bundle = await generateGraduationYearProof({
            claims,
            minGraduationYear: Number(params.minGraduationYear || 2020),
            verifierNonce: nonce,
          });
        } else if (approveTarget.requestedType === 'ZKP_CGPA') {
          bundle = await generateCgpaProof({
            claims,
            minCgpa: Number(params.minCgpa ?? 8.0),
            verifierNonce: nonce,
          });
        } else if (approveTarget.requestedType === 'ZKP_DEGREE') {
          bundle = await generateDegreeProof({ claims, verifierNonce: nonce });
        }

        await verificationRequestService.approveVerificationRequest(approveTarget.id, {
          circuitName: bundle.circuitName,
          proof: bundle.proof,
          publicSignals: bundle.publicSignals,
          verifyOnChain: true,
        });
      }

      setApproveTarget(null);
      setBanner({
        type: 'success',
        message: 'Approved verification request and sent cryptographic proof/consent to verifier.',
      });
      await loadRequests();
    } catch (err) {
      setApproveError(extractApiErrorMessage(err, 'Failed to approve verification request'));
    } finally {
      setApproving(false);
    }
  }

  async function handleConfirmReject(e) {
    e.preventDefault();
    if (!rejectTarget) return;
    setRejecting(true);
    try {
      await verificationRequestService.rejectVerificationRequest(
        rejectTarget.id,
        rejectReason.trim() || 'Declined by holder'
      );
      setRejectTarget(null);
      setRejectReason('');
      setBanner({ type: 'success', message: 'Verification request declined.' });
      await loadRequests();
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to decline verification request'),
      });
    } finally {
      setRejecting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Incoming Verification Requests</h1>
          <p className="mt-1 text-sm text-slate-600">
            Approve verifier requests with privacy-preserving Zero-Knowledge Proofs or time-limited
            selective consent.
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
        >
          <option value="">All statuses</option>
          <option value="PENDING">PENDING</option>
          <option value="APPROVED">APPROVED</option>
          <option value="REJECTED">REJECTED</option>
          <option value="EXPIRED">EXPIRED</option>
        </select>
      </div>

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

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading incoming verification requests...
        </div>
      ) : requests.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <ClipboardCheck className="mx-auto h-10 w-10 text-slate-400" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">
            No verification requests yet
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Requests created by recruiters or organizations will appear here for your explicit
            approval.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={item.status} />
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700">
                    {item.requestedType}
                  </span>
                  <span className="text-xs text-slate-500">
                    Expires {formatDateTime(item.expiresAt)}
                  </span>
                </div>
                <p className="text-sm font-semibold text-slate-900">
                  From: {item.verifierId?.organizationName || item.verifierId?.fullName} (
                  {item.verifierId?.email})
                </p>
                <p className="text-xs text-slate-600">Purpose: {item.purpose}</p>
                {item.requestedAttributes?.length > 0 && (
                  <p className="text-xs text-slate-500">
                    Requested fields: {item.requestedAttributes.join(', ')}
                  </p>
                )}
                {Object.keys(item.zkpParameters || {}).length > 0 && (
                  <p className="font-mono text-xs text-indigo-700">
                    Claim Parameters: {JSON.stringify(item.zkpParameters)}
                  </p>
                )}
              </div>

              {item.status === 'PENDING' && (
                <div className="flex shrink-0 gap-2">
                  <Button size="sm" onClick={() => openApproveModal(item)}>
                    <CheckCircle2 className="h-4 w-4" />
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      setRejectTarget(item);
                      setRejectReason('');
                    }}
                  >
                    <XCircle className="h-4 w-4" />
                    Reject
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={Boolean(approveTarget)}
        onClose={() => !approving && setApproveTarget(null)}
        title="Approve Verification Request"
        subtitle={
          approveTarget?.requestedType?.startsWith('ZKP_')
            ? 'Generates a local Groth16 Zero-Knowledge Proof in your browser bound to the verifier nonce.'
            : 'Grants time-bound consent for only the requested resource.'
        }
      >
        <form onSubmit={handleConfirmApprove} className="space-y-4">
          {loadingOptions ? (
            <p className="py-4 text-center text-xs text-slate-500">
              Loading eligible items from your vault...
            </p>
          ) : options.length === 0 ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              No matching active documents or credentials were found for {approveTarget?.requestedType}
              .
            </p>
          ) : (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Select {approveTarget?.requestedType === 'DOCUMENT' ? 'Document' : 'Credential'}
                </label>
                <select
                  value={selectedId}
                  onChange={(e) => setSelectedId(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  {options.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.title} ({opt.category || opt.credentialType})
                    </option>
                  ))}
                </select>
              </div>

              {!approveTarget?.requestedType?.startsWith('ZKP_') && (
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Consent Expiry Window
                  </label>
                  <select
                    value={expiresInHours}
                    onChange={(e) => setExpiresInHours(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="1">1 hour</option>
                    <option value="24">24 hours</option>
                    <option value="72">3 days</option>
                  </select>
                </div>
              )}
            </>
          )}

          {approveError && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {approveError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={approving}
              onClick={() => setApproveTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={options.length === 0 || loadingOptions} loading={approving}>
              {approveTarget?.requestedType?.startsWith('ZKP_')
                ? 'Generate ZKP & Approve'
                : 'Grant Consent & Approve'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(rejectTarget)}
        onClose={() => !rejecting && setRejectTarget(null)}
        title="Decline Verification Request"
        subtitle="Provide an optional reason returned to the verifier."
      >
        <form onSubmit={handleConfirmReject} className="space-y-4">
          <input
            type="text"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Optional decline reason"
            className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={rejecting}
              onClick={() => setRejectTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={rejecting}>
              Confirm Reject
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
