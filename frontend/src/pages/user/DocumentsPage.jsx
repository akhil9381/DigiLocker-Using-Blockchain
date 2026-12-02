import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Anchor,
  Archive,
  Award,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileLock2,
  FilePlus2,
  History,
  Plus,
  Search,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import * as documentService from '../../services/document.service';
import * as contractService from '../../services/contract.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import {
  DOCUMENT_CATEGORIES,
  DOCUMENT_SOURCES,
  DOCUMENT_SOURCE_LABELS,
} from '../../utils/constants';
import { formatDateTime, formatFileSize, truncateAddress, truncateCid } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { FileDropzone } from '../../components/common/FileDropzone';
import { Modal } from '../../components/common/Modal';
import { StatusBadge } from '../../components/common/StatusBadge';
import { ShareConsentModal } from '../../components/consent/ShareConsentModal';

export function DocumentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [documents, setDocuments] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [filters, setFilters] = useState({
    page: 1,
    limit: 12,
    search: '',
    category: '',
    source: '',
    sortBy: 'newest',
  });
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  // Upload modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadForm, setUploadForm] = useState({ title: '', category: 'IDENTITY', description: '' });
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);

  // Download / Preview / Anchor / Integrity / History / Archive / Share state
  const [busyDocId, setBusyDocId] = useState(null);
  const [busyAction, setBusyAction] = useState(null);
  const [previewState, setPreviewState] = useState(null);
  const [integrityResult, setIntegrityResult] = useState(null);
  const [historyState, setHistoryState] = useState(null);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiving, setArchiving] = useState(false);
  const [shareTarget, setShareTarget] = useState(null);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        page: filters.page,
        limit: filters.limit,
        sortBy: filters.sortBy,
      };
      if (filters.search.trim()) params.search = filters.search.trim();
      if (filters.category) params.category = filters.category;
      if (filters.source) params.source = filters.source;

      const result = await documentService.listDocuments(params);
      setDocuments(result.documents);
      setPagination(result.pagination);
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to load encrypted documents'),
      });
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  useEffect(() => {
    if (searchParams.get('upload') === '1') {
      openUploadModal();
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('upload');
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    return () => {
      if (previewState?.blobUrl) {
        URL.revokeObjectURL(previewState.blobUrl);
      }
    };
  }, [previewState]);

  function closePreview() {
    if (previewState?.blobUrl) {
      URL.revokeObjectURL(previewState.blobUrl);
    }
    setPreviewState(null);
  }

  function openUploadModal() {
    setSelectedFile(null);
    setUploadForm({ title: '', category: 'IDENTITY', description: '' });
    setUploadError(null);
    setUploadOpen(true);
  }

  async function handleUploadSubmit(e) {
    e.preventDefault();
    setUploadError(null);

    if (!selectedFile) {
      setUploadError('Please choose a file to encrypt and upload.');
      return;
    }
    if (uploadForm.title.trim().length < 2) {
      setUploadError('Document title must be at least 2 characters.');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('title', uploadForm.title.trim());
      formData.append('category', uploadForm.category);
      if (uploadForm.description.trim()) {
        formData.append('description', uploadForm.description.trim());
      }

      const created = await documentService.uploadDocument(formData);
      setUploadOpen(false);
      setBanner({
        type: 'success',
        message: `Encrypted and pinned "${created.title}" to IPFS (CID: ${truncateCid(created.ipfsCid)}).`,
      });
      await loadDocuments();
    } catch (err) {
      setUploadError(extractApiErrorMessage(err, 'Document upload failed'));
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(doc) {
    setBusyDocId(doc.id);
    setBusyAction('download');
    setBanner(null);
    try {
      const result = await documentService.downloadDocument(doc.id, doc.originalFilename);
      setBanner({
        type: 'success',
        message: `Decrypted "${result.filename}" and verified SHA-256 integrity (${truncateCid(result.sha256, 12, 8)}).`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to decrypt and download document'),
      });
    } finally {
      setBusyDocId(null);
      setBusyAction(null);
    }
  }

  async function handlePreview(doc) {
    setBusyDocId(doc.id);
    setBusyAction('preview');
    setBanner(null);
    try {
      const preview = await documentService.previewDocument(doc.id, doc.originalFilename);
      setPreviewState({ ...preview, title: doc.title });
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to decrypt document for preview'),
      });
    } finally {
      setBusyDocId(null);
      setBusyAction(null);
    }
  }

  async function handleAnchorOnChain(doc) {
    setBusyDocId(doc.id);
    setBusyAction('anchor');
    setBanner(null);
    try {
      const detail = await documentService.getDocument(doc.id);
      const txHash = await contractService.anchorDocumentHashOnChain({
        documentHash: detail.documentHashBytes32,
        ownerHash: detail.ownerHashBytes32,
      });
      await documentService.anchorDocument(doc.id, txHash);
      setBanner({
        type: 'success',
        message: `Anchored SHA-256 hash of "${doc.title}" on CredentialRegistry.sol (tx: ${truncateAddress(txHash, 10, 8)}).`,
      });
      await loadDocuments();
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to anchor document hash on blockchain'),
      });
    } finally {
      setBusyDocId(null);
      setBusyAction(null);
    }
  }

  async function handleVerifyIntegrity(doc) {
    setBusyDocId(doc.id);
    setBusyAction('verify');
    try {
      const res = await documentService.verifyDocumentIntegrity(doc.id);
      setIntegrityResult({ ...res, title: doc.title });
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Integrity check failed'),
      });
    } finally {
      setBusyDocId(null);
      setBusyAction(null);
    }
  }

  async function handleShowHistory(doc) {
    setBusyDocId(doc.id);
    setBusyAction('history');
    try {
      const res = await documentService.getDocumentHistory(doc.id);
      setHistoryState(res);
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to fetch document access history'),
      });
    } finally {
      setBusyDocId(null);
      setBusyAction(null);
    }
  }

  async function handleConfirmArchive() {
    if (!archiveTarget) return;
    setArchiving(true);
    try {
      await documentService.archiveDocument(archiveTarget.id);
      setArchiveTarget(null);
      setBanner({
        type: 'success',
        message: `Archived "${archiveTarget.title}" and unpinned ciphertext from local IPFS.`,
      });
      await loadDocuments();
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to archive document'),
      });
    } finally {
      setArchiving(false);
    }
  }

  async function handleCopyCid(doc) {
    try {
      await navigator.clipboard.writeText(doc.ipfsCid);
      setCopiedId(doc.id);
      setTimeout(() => setCopiedId((prev) => (prev === doc.id ? null : prev)), 1500);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Encrypted Document Vault</h1>
          <p className="mt-1 text-sm text-slate-600">
            Access both Issuer Issued official certificates and Holder Uploaded documents encrypted
            with AES-256-GCM on IPFS.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/user/request-documents"
            className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-100"
          >
            <FilePlus2 className="h-4 w-4" />
            Request from Issuer
          </Link>
          <Button onClick={openUploadModal}>
            <Plus className="h-4 w-4" />
            Upload Encrypted Document
          </Button>
        </div>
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

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value, page: 1 }))}
            placeholder="Search by document title or filename..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={filters.source}
            onChange={(e) => setFilters((prev) => ({ ...prev, source: e.target.value, page: 1 }))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Sources</option>
            <option value={DOCUMENT_SOURCES.HOLDER_UPLOADED}>Holder Uploaded</option>
            <option value={DOCUMENT_SOURCES.ISSUER_ISSUED}>Issuer Issued</option>
          </select>

          <select
            value={filters.category}
            onChange={(e) => setFilters((prev) => ({ ...prev, category: e.target.value, page: 1 }))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All categories</option>
            {DOCUMENT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={filters.sortBy}
            onChange={(e) => setFilters((prev) => ({ ...prev, sortBy: e.target.value, page: 1 }))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="title_asc">Title (A-Z)</option>
            <option value="title_desc">Title (Z-A)</option>
            <option value="size_desc">Largest First</option>
            <option value="size_asc">Smallest First</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading encrypted documents...
        </div>
      ) : documents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <FileLock2 className="mx-auto h-10 w-10 text-slate-400" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">No encrypted documents</h3>
          <p className="mt-1 text-sm text-slate-500">
            Upload your first identity, education, employment, or financial document to store
            ciphertext on IPFS.
          </p>
          <Button className="mt-4" onClick={openUploadModal}>
            <Plus className="h-4 w-4" />
            Upload Document
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {documents.map((doc) => {
            const isBusy = busyDocId === doc.id;
            return (
              <div
                key={doc.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">{doc.title}</h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {doc.originalFilename} · {formatFileSize(doc.fileSize)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge
                        status={doc.source || DOCUMENT_SOURCES.HOLDER_UPLOADED}
                        label={
                          DOCUMENT_SOURCE_LABELS[doc.source || DOCUMENT_SOURCES.HOLDER_UPLOADED] ||
                          'Holder Uploaded'
                        }
                      />
                      {doc.anchoredOnChain && (
                        <StatusBadge status="ANCHORED" label="On-Chain" />
                      )}
                      <StatusBadge status="ACTIVE" label={doc.category} />
                    </div>
                  </div>

                  {doc.description && (
                    <p className="mt-2 text-xs text-slate-600">{doc.description}</p>
                  )}

                  <dl className="mt-4 space-y-1.5 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                    {doc.source === DOCUMENT_SOURCES.ISSUER_ISSUED && doc.issuerName && (
                      <div className="flex items-center justify-between gap-2">
                        <dt className="font-medium text-slate-500">Issued By</dt>
                        <dd className="font-medium text-indigo-800">{doc.issuerName}</dd>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <dt className="font-medium text-slate-500">IPFS CID</dt>
                      <dd className="flex items-center gap-1.5 font-mono text-slate-800">
                        <span>{truncateCid(doc.ipfsCid)}</span>
                        <button
                          type="button"
                          onClick={() => handleCopyCid(doc)}
                          title="Copy full IPFS CID"
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                        >
                          {copiedId === doc.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="font-medium text-slate-500">SHA-256</dt>
                      <dd className="font-mono text-slate-800">{truncateCid(doc.fileHash, 10, 6)}</dd>
                    </div>
                    {doc.anchorTxHash && (
                      <div className="flex items-center justify-between gap-2">
                        <dt className="font-medium text-slate-500">Anchor Tx</dt>
                        <dd className="font-mono text-slate-800">
                          {truncateAddress(doc.anchorTxHash, 8, 6)}
                        </dd>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <dt className="font-medium text-slate-500">Uploaded</dt>
                      <dd>{formatDateTime(doc.createdAt)}</dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-end gap-1.5 border-t border-slate-100 pt-3">
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={isBusy && busyAction === 'preview'}
                    onClick={() => handlePreview(doc)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Preview
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={isBusy && busyAction === 'download'}
                    onClick={() => handleDownload(doc)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </Button>
                  {!doc.anchoredOnChain && (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={isBusy && busyAction === 'anchor'}
                      onClick={() => handleAnchorOnChain(doc)}
                    >
                      <Anchor className="h-3.5 w-3.5" />
                      Anchor
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={isBusy && busyAction === 'verify'}
                    onClick={() => handleVerifyIntegrity(doc)}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Integrity
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={isBusy && busyAction === 'history'}
                    onClick={() => handleShowHistory(doc)}
                  >
                    <History className="h-3.5 w-3.5" />
                    History
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setShareTarget(doc)}>
                    <Share2 className="h-3.5 w-3.5" />
                    Share
                  </Button>
                  {doc.credentialId && (
                    <Link
                      to="/user/credentials"
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                    >
                      <Award className="h-3.5 w-3.5" />
                      ZKP / QR
                    </Link>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setArchiveTarget(doc)}>
                    <Archive className="h-3.5 w-3.5 text-rose-600" />
                    <span className="text-rose-600">Archive</span>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} documents)
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={pagination.page <= 1}
              onClick={() => setFilters((prev) => ({ ...prev, page: prev.page - 1 }))}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setFilters((prev) => ({ ...prev, page: prev.page + 1 }))}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      <Modal
        isOpen={Boolean(previewState)}
        onClose={closePreview}
        title={previewState?.title || 'Document Preview'}
        subtitle={
          previewState
            ? `${previewState.filename} · SHA-256: ${truncateCid(previewState.sha256, 10, 6)}`
            : ''
        }
      >
        {previewState && (
          <div className="space-y-3">
            {previewState.mimeType.startsWith('image/') ? (
              <img
                src={previewState.blobUrl}
                alt={previewState.filename}
                className="max-h-96 w-full rounded-lg border border-slate-200 object-contain"
              />
            ) : previewState.mimeType === 'application/pdf' ? (
              <iframe
                title={previewState.filename}
                src={previewState.blobUrl}
                className="h-96 w-full rounded-lg border border-slate-200"
              />
            ) : previewState.textContent !== null ? (
              <pre className="max-h-96 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800">
                {previewState.textContent}
              </pre>
            ) : (
              <p className="text-sm text-slate-600">
                Inline preview is not supported for {previewState.mimeType}. Use Download instead.
              </p>
            )}
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(integrityResult)}
        onClose={() => setIntegrityResult(null)}
        title="Cryptographic Integrity Report"
        subtitle={integrityResult?.title || ''}
      >
        {integrityResult && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
              <span className="font-semibold text-slate-700">IPFS & AES-256-GCM Check</span>
              <StatusBadge
                status={integrityResult.verified ? 'VERIFIED' : 'FAILURE'}
                label={integrityResult.verified ? 'SHA-256 MATCH' : 'TAMPERED / MISSING'}
              />
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
              <span className="font-semibold text-slate-700">On-Chain Hash Anchor</span>
              <StatusBadge
                status={integrityResult.onChainAnchored ? 'ANCHORED' : 'PENDING'}
                label={integrityResult.onChainAnchored ? 'ANCHORED' : 'NOT ANCHORED'}
              />
            </div>
            <dl className="space-y-1.5 rounded-lg bg-slate-50 p-3 text-slate-600">
              <div className="flex justify-between gap-2">
                <dt>IPFS Ciphertext Fetch</dt>
                <dd className="font-semibold text-slate-800">
                  {integrityResult.ipfsAvailable ? 'Reachable' : 'Unavailable'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Stored SHA-256</dt>
                <dd className="font-mono text-slate-800">
                  {truncateCid(integrityResult.fileHash, 12, 8)}
                </dd>
              </div>
              {integrityResult.anchorTxHash && (
                <div className="flex justify-between gap-2">
                  <dt>Anchor Tx</dt>
                  <dd className="font-mono text-slate-800">
                    {truncateAddress(integrityResult.anchorTxHash, 10, 8)}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(historyState)}
        onClose={() => setHistoryState(null)}
        title="Document Access History"
        subtitle={historyState?.document?.title || ''}
      >
        {historyState && (
          <div className="max-h-80 space-y-2 overflow-y-auto text-xs">
            {historyState.history.length === 0 ? (
              <p className="py-4 text-center text-slate-500">No history events recorded.</p>
            ) : (
              historyState.history.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-2.5"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{entry.action}</p>
                    <p className="text-[11px] text-slate-500">
                      {entry.actorEmail || entry.actorRole} · {formatDateTime(entry.createdAt)}
                    </p>
                  </div>
                  <StatusBadge status={entry.status} />
                </div>
              ))
            )}
          </div>
        )}
      </Modal>

      <Modal
        isOpen={uploadOpen}
        onClose={() => !uploading && setUploadOpen(false)}
        title="Upload & Encrypt Document"
        subtitle="Encrypted in memory using AES-256-GCM before storing ciphertext on IPFS."
      >
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          <FileDropzone
            file={selectedFile}
            onFileSelect={(picked) => {
              setSelectedFile(picked);
              if (picked && !uploadForm.title) {
                const base = picked.name.replace(/\.[^.]+$/, '');
                setUploadForm((prev) => ({ ...prev, title: base.slice(0, 150) }));
              }
            }}
          />

          <div>
            <label htmlFor="doc-title" className="block text-sm font-medium text-slate-700">
              Document Title
            </label>
            <input
              id="doc-title"
              type="text"
              required
              value={uploadForm.title}
              onChange={(e) => setUploadForm((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="e.g. National Identity Card"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="doc-category" className="block text-sm font-medium text-slate-700">
              Category
            </label>
            <select
              id="doc-category"
              value={uploadForm.category}
              onChange={(e) => setUploadForm((prev) => ({ ...prev, category: e.target.value }))}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              {DOCUMENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="doc-desc" className="block text-sm font-medium text-slate-700">
              Description (optional)
            </label>
            <textarea
              id="doc-desc"
              rows={2}
              value={uploadForm.description}
              onChange={(e) => setUploadForm((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="Short reference note"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {uploadError && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {uploadError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              disabled={uploading}
              onClick={() => setUploadOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={uploading}>
              <CheckCircle2 className="h-4 w-4" />
              Encrypt & Pin to IPFS
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(archiveTarget)}
        onClose={() => !archiving && setArchiveTarget(null)}
        title="Archive Document"
        subtitle="Archiving marks the document inactive, prevents downloads, and unpins it from local IPFS."
      >
        <p className="text-sm text-slate-700">
          Are you sure you want to archive{' '}
          <span className="font-semibold text-slate-900">{archiveTarget?.title}</span>?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={archiving}
            onClick={() => setArchiveTarget(null)}
          >
            Cancel
          </Button>
          <Button type="button" variant="danger" loading={archiving} onClick={handleConfirmArchive}>
            Archive Document
          </Button>
        </div>
      </Modal>

      <ShareConsentModal
        isOpen={Boolean(shareTarget)}
        resourceType="DOCUMENT"
        resource={shareTarget}
        onClose={() => setShareTarget(null)}
        onCreated={() =>
          setBanner({
            type: 'success',
            message: `Granted time-bound access for "${shareTarget?.title}". Manage shares under Consent Shares.`,
          })
        }
      />
    </div>
  );
}
