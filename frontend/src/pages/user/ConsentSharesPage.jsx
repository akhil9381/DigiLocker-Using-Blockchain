import { useCallback, useEffect, useState } from 'react';
import { Ban, Plus, Share2, ShieldCheck } from 'lucide-react';
import * as consentService from '../../services/consent.service';
import * as documentService from '../../services/document.service';
import * as credentialService from '../../services/credential.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import { formatDateTime } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { StatusBadge } from '../../components/common/StatusBadge';
import { ShareConsentModal } from '../../components/consent/ShareConsentModal';

export function ConsentSharesPage() {
  const [consents, setConsents] = useState([]);
  const [filters, setFilters] = useState({ page: 1, limit: 20, status: '', resourceType: '' });
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [revokingId, setRevokingId] = useState(null);

  // Quick picker modal to create a new share from this page
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerType, setPickerType] = useState('DOCUMENT');
  const [pickerItems, setPickerItems] = useState([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [shareTarget, setShareTarget] = useState(null);

  const loadConsents = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page: filters.page, limit: filters.limit };
      if (filters.status) params.status = filters.status;
      if (filters.resourceType) params.resourceType = filters.resourceType;
      const res = await consentService.listConsents(params);
      setConsents(res.consents);
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to load consent grants'),
      });
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadConsents();
  }, [loadConsents]);

  async function openResourcePicker(type = 'DOCUMENT') {
    setPickerType(type);
    setPickerOpen(true);
    setPickerLoading(true);
    try {
      if (type === 'DOCUMENT') {
        const res = await documentService.listDocuments({ limit: 50 });
        setPickerItems(res.documents);
      } else {
        const res = await credentialService.listCredentials({ status: 'ACTIVE', limit: 50 });
        setPickerItems(res.credentials);
      }
    } catch {
      setPickerItems([]);
    } finally {
      setPickerLoading(false);
    }
  }

  async function handleRevoke(consent) {
    setRevokingId(consent.id);
    setBanner(null);
    try {
      await consentService.revokeConsent(consent.id);
      setBanner({
        type: 'success',
        message: `Revoked verifier access for ${consent.verifierId?.email || 'verifier'}.`,
      });
      await loadConsents();
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to revoke consent'),
      });
    } finally {
      setRevokingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Consent & Selective Sharing</h1>
          <p className="mt-1 text-sm text-slate-600">
            Grant time-bound, revocable access to encrypted documents or selective credential
            attributes.
          </p>
        </div>

        <Button onClick={() => openResourcePicker('DOCUMENT')}>
          <Plus className="h-4 w-4" />
          New Consent Share
        </Button>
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

      <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <select
          value={filters.resourceType}
          onChange={(e) => setFilters((p) => ({ ...p, resourceType: e.target.value, page: 1 }))}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
        >
          <option value="">All resources</option>
          <option value="DOCUMENT">Documents</option>
          <option value="CREDENTIAL">Credentials</option>
        </select>

        <select
          value={filters.status}
          onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value, page: 1 }))}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
        >
          <option value="">All statuses</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="REVOKED">REVOKED</option>
          <option value="EXPIRED">EXPIRED</option>
        </select>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading consent shares...
        </div>
      ) : consents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Share2 className="mx-auto h-10 w-10 text-slate-400" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">No consent shares granted</h3>
          <p className="mt-1 text-sm text-slate-500">
            Share an encrypted document or selective credential attributes with a verified verifier.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {consents.map((grant) => {
            const title =
              grant.resourceType === 'DOCUMENT'
                ? grant.documentId?.title || 'Encrypted Document'
                : grant.credentialId?.title || 'Verifiable Credential';
            return (
              <div
                key={grant.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {grant.resourceType} · Shared with{' '}
                        <span className="font-medium text-slate-700">
                          {grant.verifierId?.email}
                        </span>
                      </p>
                    </div>
                    <StatusBadge status={grant.status} />
                  </div>

                  <p className="mt-2 text-xs text-slate-600">Purpose: {grant.purpose}</p>

                  {grant.resourceType === 'CREDENTIAL' && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {grant.allowedAttributes?.length ? (
                        grant.allowedAttributes.map((attr) => (
                          <span
                            key={attr}
                            className="rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-[11px] text-indigo-700"
                          >
                            {attr}
                          </span>
                        ))
                      ) : (
                        <span className="text-[11px] text-slate-500">
                          Public commitment status only (no attributes disclosed)
                        </span>
                      )}
                    </div>
                  )}

                  <dl className="mt-3 space-y-1 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Views used</dt>
                      <dd className="font-medium text-slate-800">
                        {grant.accessCount} / {grant.maxAccessCount || '∞'}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Expires</dt>
                      <dd>{formatDateTime(grant.expiresAt)}</dd>
                    </div>
                  </dl>
                </div>

                {grant.status === 'ACTIVE' && (
                  <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
                    <Button
                      size="sm"
                      variant="danger"
                      loading={revokingId === grant.id}
                      onClick={() => handleRevoke(grant)}
                    >
                      <Ban className="h-3.5 w-3.5" />
                      Revoke Consent
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Select Resource to Share"
        subtitle="Pick an active encrypted document or credential."
      >
        <div className="space-y-4">
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={pickerType === 'DOCUMENT' ? 'primary' : 'secondary'}
              onClick={() => openResourcePicker('DOCUMENT')}
            >
              Documents
            </Button>
            <Button
              size="sm"
              variant={pickerType === 'CREDENTIAL' ? 'primary' : 'secondary'}
              onClick={() => openResourcePicker('CREDENTIAL')}
            >
              Credentials
            </Button>
          </div>

          {pickerLoading ? (
            <p className="py-4 text-center text-xs text-slate-500">Loading items...</p>
          ) : pickerItems.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500">
              No active {pickerType.toLowerCase()}s available to share.
            </p>
          ) : (
            <div className="max-h-60 space-y-2 overflow-y-auto">
              {pickerItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setPickerOpen(false);
                    setShareTarget({ resourceType: pickerType, resource: item });
                  }}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-200 p-3 text-left text-sm hover:border-indigo-400 hover:bg-indigo-50/40"
                >
                  <div>
                    <p className="font-medium text-slate-900">{item.title}</p>
                    <p className="text-xs text-slate-500">
                      {item.originalFilename || item.credentialType}
                    </p>
                  </div>
                  <Share2 className="h-4 w-4 text-indigo-600" />
                </button>
              ))}
            </div>
          )}
        </div>
      </Modal>

      <ShareConsentModal
        isOpen={Boolean(shareTarget)}
        resourceType={shareTarget?.resourceType}
        resource={shareTarget?.resource}
        onClose={() => setShareTarget(null)}
        onCreated={() => {
          setBanner({ type: 'success', message: 'Consent share grant created.' });
          loadConsents();
        }}
      />
    </div>
  );
}
