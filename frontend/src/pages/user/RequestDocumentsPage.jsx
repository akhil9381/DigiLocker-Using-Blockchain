import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  FileLock2,
  FilePlus2,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import * as documentRequestService from '../../services/documentRequest.service';
import * as documentService from '../../services/document.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import {
  CREDENTIAL_TYPES,
  CREDENTIAL_TYPE_LABELS,
  DOCUMENT_CATEGORIES,
  DOCUMENT_REQUEST_TEMPLATES,
} from '../../utils/constants';
import { truncateAddress, truncateCid } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { FileDropzone } from '../../components/common/FileDropzone';
import { StatusBadge } from '../../components/common/StatusBadge';

const RAW_AADHAAR_REGEX = /^\d{4}[\s-]?\d{4}[\s-]?\d{4}$/;

export function RequestDocumentsPage() {
  const { user } = useAuth();
  const [mode, setMode] = useState('ISSUER'); // 'ISSUER' | 'MANUAL'

  // Issuer request form state
  const [documentType, setDocumentType] = useState('DEGREE_CERTIFICATE');
  const [documentCategory, setDocumentCategory] = useState(
    DOCUMENT_REQUEST_TEMPLATES.DEGREE_CERTIFICATE.defaultCategory
  );
  const [issuerSearch, setIssuerSearch] = useState('');
  const [issuers, setIssuers] = useState([]);
  const [issuersLoading, setIssuersLoading] = useState(true);
  const [selectedIssuerId, setSelectedIssuerId] = useState('');
  const [identificationDetails, setIdentificationDetails] = useState({});
  const [supportingInformation, setSupportingInformation] = useState({});
  const [description, setDescription] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [requestBanner, setRequestBanner] = useState(null);
  const [createdRequest, setCreatedRequest] = useState(null);

  // Manual upload state (preserves manual workflow directly alongside issuer request)
  const [selectedFile, setSelectedFile] = useState(null);
  const [manualForm, setManualForm] = useState({
    title: '',
    category: 'IDENTITY',
    description: '',
  });
  const [uploadingManual, setUploadingManual] = useState(false);
  const [manualBanner, setManualBanner] = useState(null);

  const template =
    DOCUMENT_REQUEST_TEMPLATES[documentType] || DOCUMENT_REQUEST_TEMPLATES.DEGREE_CERTIFICATE;

  useEffect(() => {
    const nextTemplate = DOCUMENT_REQUEST_TEMPLATES[documentType];
    if (nextTemplate?.defaultCategory) {
      setDocumentCategory(nextTemplate.defaultCategory);
    }
    setIdentificationDetails({});
    setSupportingInformation((prev) => {
      const next = {};
      if (documentType === 'DEGREE_CERTIFICATE' && user?.fullName && !prev.studentName) {
        next.studentName = user.fullName;
      }
      return next;
    });
  }, [documentType, user?.fullName]);

  const loadAuthorizedIssuers = useCallback(async () => {
    setIssuersLoading(true);
    try {
      const params = { documentType, limit: 30 };
      if (issuerSearch.trim()) params.search = issuerSearch.trim();
      const res = await documentRequestService.listAuthorizedIssuers(params);
      setIssuers(res.issuers);
      if (res.issuers.length > 0) {
        setSelectedIssuerId((prev) =>
          res.issuers.some((i) => i.id === prev) ? prev : res.issuers[0].id
        );
      } else {
        setSelectedIssuerId('');
      }
    } catch (err) {
      setRequestBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to load authorized institutions'),
      });
    } finally {
      setIssuersLoading(false);
    }
  }, [documentType, issuerSearch]);

  useEffect(() => {
    if (mode === 'ISSUER') {
      loadAuthorizedIssuers();
    }
  }, [mode, loadAuthorizedIssuers]);

  function handleSelectIssuer(issuer) {
    setSelectedIssuerId(issuer.id);
    if (
      (documentType === 'DEGREE_CERTIFICATE' || documentType === 'MARKSHEET') &&
      issuer.institutionName
    ) {
      setSupportingInformation((prev) => ({
        ...prev,
        universityName: prev.universityName || issuer.institutionName,
      }));
    }
    if (documentType === 'EMPLOYMENT_PROOF' && issuer.institutionName) {
      setSupportingInformation((prev) => ({
        ...prev,
        employerName: prev.employerName || issuer.institutionName,
      }));
    }
  }

  async function handleRequestSubmit(e) {
    e.preventDefault();
    setRequestBanner(null);
    setCreatedRequest(null);

    if (!selectedIssuerId) {
      setRequestBanner({
        type: 'error',
        message: 'Select an authorized issuer institution before submitting.',
      });
      return;
    }

    const cleanedIds = {};
    for (const field of template.identificationFields) {
      const raw = String(identificationDetails[field.key] ?? '').trim();
      if (RAW_AADHAAR_REGEX.test(raw)) {
        setRequestBanner({
          type: 'error',
          message:
            'Do not enter full 12-digit Aadhaar numbers. Use your institutional ID or masked last-4 reference.',
        });
        return;
      }
      if (field.required && !raw) {
        setRequestBanner({
          type: 'error',
          message: `${field.label} is required for ${CREDENTIAL_TYPE_LABELS[documentType]}.`,
        });
        return;
      }
      if (raw) cleanedIds[field.key] = raw;
    }

    const cleanedSupporting = {};
    for (const field of template.supportingFields) {
      const raw = String(supportingInformation[field.key] ?? '').trim();
      if (RAW_AADHAAR_REGEX.test(raw)) {
        setRequestBanner({
          type: 'error',
          message: 'Do not include raw 12-digit Aadhaar numbers in supporting details.',
        });
        return;
      }
      if (field.required && !raw) {
        setRequestBanner({
          type: 'error',
          message: `${field.label} is required for ${CREDENTIAL_TYPE_LABELS[documentType]}.`,
        });
        return;
      }
      if (raw) {
        cleanedSupporting[field.key] = field.type === 'number' ? Number(raw) : raw;
      }
    }

    setSubmittingRequest(true);
    try {
      const reqRecord = await documentRequestService.createDocumentRequest({
        issuerId: selectedIssuerId,
        documentCategory,
        documentType,
        identificationDetails: cleanedIds,
        supportingInformation: cleanedSupporting,
        description: description.trim(),
      });
      setCreatedRequest(reqRecord);
      setRequestBanner({
        type: 'success',
        message: `Document request ${reqRecord.requestId} submitted to ${reqRecord.issuer?.institutionName || 'authorized issuer'}.`,
      });
      setIdentificationDetails({});
      setDescription('');
    } catch (err) {
      setRequestBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to submit document request'),
      });
    } finally {
      setSubmittingRequest(false);
    }
  }

  async function handleManualUploadSubmit(e) {
    e.preventDefault();
    setManualBanner(null);

    if (!selectedFile) {
      setManualBanner({ type: 'error', message: 'Select a PDF or image file to encrypt and upload.' });
      return;
    }
    if (manualForm.title.trim().length < 2) {
      setManualBanner({ type: 'error', message: 'Document title must be at least 2 characters.' });
      return;
    }

    setUploadingManual(true);
    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      fd.append('title', manualForm.title.trim());
      fd.append('category', manualForm.category);
      if (manualForm.description.trim()) {
        fd.append('description', manualForm.description.trim());
      }
      const created = await documentService.uploadDocument(fd);
      setSelectedFile(null);
      setManualForm({ title: '', category: 'IDENTITY', description: '' });
      setManualBanner({
        type: 'success',
        message: `Encrypted and pinned "${created.title}" to IPFS (CID: ${truncateCid(created.ipfsCid)}). Manage anchoring and preview in Documents Vault.`,
      });
    } catch (err) {
      setManualBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Manual upload failed'),
      });
    } finally {
      setUploadingManual(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Request or Upload Documents</h1>
          <p className="mt-1 text-sm text-slate-600">
            Acquire verifiable credentials directly from authorized institutions or manually encrypt
            and store personal files on IPFS.
          </p>
        </div>
        <Link
          to="/user/document-requests"
          className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          My Document Requests
        </Link>
      </div>

      {/* Dual Acquisition Mode Switcher */}
      <div className="grid gap-4 md:grid-cols-2">
        <button
          type="button"
          onClick={() => setMode('ISSUER')}
          className={`flex items-start gap-3 rounded-xl border p-4 text-left transition ${
            mode === 'ISSUER'
              ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div className="rounded-lg bg-indigo-600 p-2 text-white">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">A. Request from Authorized Issuer</p>
            <p className="mt-0.5 text-xs text-slate-600">
              Submit your institutional ID details to a university, college, or agency to receive a
              signed, blockchain-anchored credential and official PDF.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setMode('MANUAL')}
          className={`flex items-start gap-3 rounded-xl border p-4 text-left transition ${
            mode === 'MANUAL'
              ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div className="rounded-lg bg-slate-800 p-2 text-white">
            <FileLock2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">B. Upload Manually (Holder Vault)</p>
            <p className="mt-0.5 text-xs text-slate-600">
              Encrypt PDFs or images with AES-256-GCM, store ciphertext on IPFS, and anchor SHA-256
              hashes directly on Ethereum.
            </p>
          </div>
        </button>
      </div>

      {mode === 'ISSUER' ? (
        <form onSubmit={handleRequestSubmit} className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <FilePlus2 className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-semibold text-slate-900">
                Request Official Document from Registered Issuer
              </h2>
            </div>
            <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700">
              AES-256-GCM Protected Submission
            </span>
          </div>

          {requestBanner && (
            <div
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
                requestBanner.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              <div className="flex items-center gap-2">
                {requestBanner.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                )}
                <span>{requestBanner.message}</span>
              </div>
              {createdRequest && (
                <Link
                  to="/user/document-requests"
                  className="text-xs font-semibold text-emerald-900 underline"
                >
                  Track Request ({createdRequest.requestId})
                </Link>
              )}
            </div>
          )}

          {/* Step 1: Category & Document Type */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Document Category</label>
              <select
                value={documentCategory}
                onChange={(e) => setDocumentCategory(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                {DOCUMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">Document Type</label>
              <select
                value={documentType}
                onChange={(e) => setDocumentType(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                {CREDENTIAL_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Step 2: Search & Select Authorized Issuer */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Select Authorized Institution Issuer
                </h3>
                <p className="text-xs text-slate-500">
                  Only blockchain-authorized issuers supporting {CREDENTIAL_TYPE_LABELS[documentType]}{' '}
                  are listed.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={issuerSearch}
                  onChange={(e) => setIssuerSearch(e.target.value)}
                  placeholder="Search institution or reg ID..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            {issuersLoading ? (
              <p className="py-4 text-center text-xs text-slate-500">
                Verifying authorized issuers on IssuerRegistry.sol...
              </p>
            ) : issuers.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-white p-4 text-center text-xs text-slate-500">
                No on-chain authorized issuers matched this document type/search. Ask an
                administrator to authorize an issuer on `IssuerRegistry.sol`.
              </div>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {issuers.map((issuer) => {
                  const selected = selectedIssuerId === issuer.id;
                  return (
                    <button
                      key={issuer.id}
                      type="button"
                      onClick={() => handleSelectIssuer(issuer)}
                      className={`rounded-xl border bg-white p-3 text-left transition ${
                        selected
                          ? 'border-indigo-600 ring-2 ring-indigo-600/20'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {issuer.institutionName}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {issuer.institutionType}
                            {issuer.institutionRegistrationId
                              ? ` · Reg: ${issuer.institutionRegistrationId}`
                              : ''}
                          </p>
                        </div>
                        <StatusBadge status="VERIFIED" label="On-Chain" />
                      </div>
                      <p className="mt-1.5 font-mono text-[11px] text-slate-500">
                        Wallet: {truncateAddress(issuer.walletAddress)}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Step 3: Dynamic Identification Fields */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Identification Details ({CREDENTIAL_TYPE_LABELS[documentType]})
              </h3>
              <span className="text-[11px] text-amber-700">
                Privacy safeguard: never enter full 12-digit Aadhaar numbers.
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {template.identificationFields.map((field) => (
                <div key={field.key}>
                  <label className="block text-xs font-medium text-slate-700">
                    {field.label} {field.required && <span className="text-rose-500">*</span>}
                  </label>
                  <input
                    type="text"
                    required={field.required}
                    value={identificationDetails[field.key] ?? ''}
                    onChange={(e) =>
                      setIdentificationDetails((prev) => ({
                        ...prev,
                        [field.key]: e.target.value,
                      }))
                    }
                    placeholder={field.placeholder}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Step 4: Dynamic Supporting Information */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Supporting Institutional Information</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              {template.supportingFields.map((field) => (
                <div key={field.key}>
                  <label className="block text-xs font-medium text-slate-700">
                    {field.label} {field.required && <span className="text-rose-500">*</span>}
                  </label>
                  <input
                    type={field.type || 'text'}
                    required={field.required}
                    value={supportingInformation[field.key] ?? ''}
                    onChange={(e) =>
                      setSupportingInformation((prev) => ({
                        ...prev,
                        [field.key]: e.target.value,
                      }))
                    }
                    placeholder={field.placeholder}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Additional Context / Description (Optional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Any context helping the institutional registrar locate your record..."
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <Link
              to="/user/document-requests"
              className="text-sm font-medium text-slate-600 hover:text-slate-900"
            >
              View Submitted Requests
            </Link>
            <Button type="submit" loading={submittingRequest} disabled={!selectedIssuerId}>
              <Send className="h-4 w-4" />
              Submit Document Request
            </Button>
          </div>
        </form>
      ) : (
        <form
          onSubmit={handleManualUploadSubmit}
          className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <FileLock2 className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-semibold text-slate-900">
                Upload Personal Document Manually (AES-256-GCM + IPFS)
              </h2>
            </div>
            <Link to="/user/documents" className="text-xs font-medium text-indigo-600 hover:underline">
              Open Full Vault →
            </Link>
          </div>

          {manualBanner && (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm ${
                manualBanner.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              <span className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                {manualBanner.message}
              </span>
              {manualBanner.type === 'success' && (
                <Link to="/user/documents" className="text-xs font-semibold text-emerald-900 underline">
                  Preview / Anchor in Vault
                </Link>
              )}
            </div>
          )}

          <FileDropzone file={selectedFile} onFileSelect={setSelectedFile} />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Document Title</label>
              <input
                type="text"
                required
                value={manualForm.title}
                onChange={(e) => setManualForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Passport Scan or Rental Agreement"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">Category</label>
              <select
                value={manualForm.category}
                onChange={(e) => setManualForm((p) => ({ ...p, category: e.target.value }))}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                {DOCUMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Description (Optional)</label>
            <textarea
              rows={2}
              value={manualForm.description}
              onChange={(e) => setManualForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Optional note for your personal encrypted vault..."
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <Link to="/user/documents" className="text-sm font-medium text-slate-600 hover:text-slate-900">
              Manage Uploaded Documents
            </Link>
            <Button type="submit" loading={uploadingManual}>
              Encrypt & Upload to IPFS
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
