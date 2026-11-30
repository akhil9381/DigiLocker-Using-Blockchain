import { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck, Send, ShieldCheck } from 'lucide-react';
import * as verificationRequestService from '../../services/verificationRequest.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import { formatDateTime } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { StatusBadge } from '../../components/common/StatusBadge';

const REQUEST_OPTIONS = [
  { value: 'ZKP_AGE', label: 'ZKP: Age Threshold Proof (age >= X)' },
  { value: 'ZKP_GRADUATION_YEAR', label: 'ZKP: Graduation Year >= Year' },
  { value: 'ZKP_CGPA', label: 'ZKP: CGPA >= Threshold' },
  { value: 'ZKP_DEGREE', label: 'ZKP: Valid Degree Possession' },
  { value: 'CREDENTIAL', label: 'Consent: Selective Credential Attributes' },
  { value: 'DOCUMENT', label: 'Consent: Encrypted Vault Document' },
];

export function VerifierRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState(null);

  const [form, setForm] = useState({
    userEmail: '',
    requestedType: 'ZKP_CGPA',
    minAge: 18,
    minGraduationYear: 2022,
    minCgpa: 8.0,
    requestedAttributesText: 'fullName, degree',
    purpose: '',
    expiresInHours: 72,
  });

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await verificationRequestService.listVerificationRequests({ limit: 30 });
      setRequests(res.requests);
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to load verification requests'),
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  async function handleCreate(e) {
    e.preventDefault();
    setBanner(null);
    setSubmitting(true);
    try {
      const payload = {
        userEmail: form.userEmail.trim(),
        requestedType: form.requestedType,
        purpose: form.purpose.trim(),
        expiresInHours: Number(form.expiresInHours),
      };

      if (form.requestedType === 'ZKP_AGE') {
        payload.zkpParameters = { minAge: Number(form.minAge) };
      } else if (form.requestedType === 'ZKP_GRADUATION_YEAR') {
        payload.zkpParameters = { minGraduationYear: Number(form.minGraduationYear) };
      } else if (form.requestedType === 'ZKP_CGPA') {
        payload.zkpParameters = { minCgpa: Number(form.minCgpa) };
      } else if (form.requestedType === 'CREDENTIAL') {
        payload.requestedAttributes = form.requestedAttributesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }

      await verificationRequestService.createVerificationRequest(payload);
      setForm((p) => ({ ...p, userEmail: '', purpose: '' }));
      setBanner({
        type: 'success',
        message: 'Verification request dispatched! User notified to approve or decline.',
      });
      await loadRequests();
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to send verification request'),
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Credential Verification Requests</h1>
        <p className="mt-1 text-sm text-slate-600">
          Request user consent or privacy-preserving Zero-Knowledge Proofs—you never gain
          unrestricted access without explicit holder approval.
        </p>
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

      <form
        onSubmit={handleCreate}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h2 className="text-base font-semibold text-slate-900">Create Verification Request</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Candidate / Citizen Email
            </label>
            <input
              type="email"
              required
              value={form.userEmail}
              onChange={(e) => setForm((p) => ({ ...p, userEmail: e.target.value }))}
              placeholder="citizen@example.com"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Verification Type</label>
            <select
              value={form.requestedType}
              onChange={(e) => setForm((p) => ({ ...p, requestedType: e.target.value }))}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              {REQUEST_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {form.requestedType === 'ZKP_AGE' && (
            <div>
              <label className="block text-sm font-medium text-slate-700">Minimum Age</label>
              <input
                type="number"
                min={1}
                max={150}
                value={form.minAge}
                onChange={(e) => setForm((p) => ({ ...p, minAge: e.target.value }))}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          {form.requestedType === 'ZKP_GRADUATION_YEAR' && (
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Minimum Graduation Year
              </label>
              <input
                type="number"
                min={1950}
                max={2100}
                value={form.minGraduationYear}
                onChange={(e) => setForm((p) => ({ ...p, minGraduationYear: e.target.value }))}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          {form.requestedType === 'ZKP_CGPA' && (
            <div>
              <label className="block text-sm font-medium text-slate-700">Minimum CGPA</label>
              <input
                type="number"
                step="0.01"
                min={0}
                max={10}
                value={form.minCgpa}
                onChange={(e) => setForm((p) => ({ ...p, minCgpa: e.target.value }))}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          {form.requestedType === 'CREDENTIAL' && (
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700">
                Requested Attributes (comma-separated)
              </label>
              <input
                type="text"
                value={form.requestedAttributesText}
                onChange={(e) => setForm((p) => ({ ...p, requestedAttributesText: e.target.value }))}
                placeholder="fullName, degree, graduationYear"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-slate-700">
              Purpose / Hiring Role
            </label>
            <input
              type="text"
              required
              value={form.purpose}
              onChange={(e) => setForm((p) => ({ ...p, purpose: e.target.value }))}
              placeholder="e.g. Software Engineer Graduate Eligibility Check"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="submit" loading={submitting}>
            <Send className="h-4 w-4" />
            Send Request
          </Button>
        </div>
      </form>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">Sent Verification Requests</h2>
          <button
            type="button"
            onClick={loadRequests}
            className="text-xs font-medium text-indigo-600 hover:text-indigo-500"
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading verification requests...
          </div>
        ) : requests.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            <ClipboardCheck className="mx-auto mb-2 h-8 w-8 text-slate-300" />
            No verification requests sent yet.
          </div>
        ) : (
          <div className="space-y-3">
            {requests.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center"
              >
                <div className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={item.status} />
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-slate-700">
                      {item.requestedType}
                    </span>
                    <span className="text-slate-500">
                      Target: <strong className="text-slate-800">{item.userId?.email}</strong>
                    </span>
                    <span className="text-slate-400">· {formatDateTime(item.createdAt)}</span>
                  </div>
                  <p className="text-slate-700">Purpose: {item.purpose}</p>
                  {item.responseVerificationLogId && (
                    <p className="font-mono text-emerald-700">
                      ZKP Verdict: {item.responseVerificationLogId.verdict} (
                      {JSON.stringify(item.responseVerificationLogId.claimSummary)})
                    </p>
                  )}
                  {item.rejectionReason && (
                    <p className="text-rose-700">Decline Reason: {item.rejectionReason}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
