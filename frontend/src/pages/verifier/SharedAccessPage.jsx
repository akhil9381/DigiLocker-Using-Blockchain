import { useCallback, useEffect, useState } from 'react';
import { Download, Eye, ShieldCheck } from 'lucide-react';
import * as consentService from '../../services/consent.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import { formatDateTime, truncateCid } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { StatusBadge } from '../../components/common/StatusBadge';

export function SharedAccessPage() {
  const [consents, setConsents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [banner, setBanner] = useState(null);
  const [disclosedModal, setDisclosedModal] = useState(null);

  const loadShares = useCallback(async () => {
    setLoading(true);
    try {
      const res = await consentService.listConsents({ page: 1, limit: 30 });
      setConsents(res.consents);
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to load shared grants'),
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadShares();
  }, [loadShares]);

  async function handleDownloadDocument(grant) {
    setBusyId(grant.id);
    setBanner(null);
    try {
      const res = await consentService.downloadSharedDocument(
        grant.id,
        grant.documentId?.originalFilename || 'shared-document'
      );
      setBanner({
        type: 'success',
        message: `Decrypted "${res.filename}" via consent and verified SHA-256 (${truncateCid(res.sha256, 12, 8)}).`,
      });
      await loadShares();
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Unable to access shared document'),
      });
      await loadShares();
    } finally {
      setBusyId(null);
    }
  }

  async function handleInspectCredential(grant) {
    setBusyId(grant.id);
    setBanner(null);
    try {
      const data = await consentService.getSharedCredential(grant.id);
      setDisclosedModal(data);
      await loadShares();
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Unable to access shared credential'),
      });
      await loadShares();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Consented Shared Access</h1>
          <p className="mt-1 text-sm text-slate-600">
            Documents and selectively disclosed credentials shared with your Verifier account.
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={loadShares}>
          Refresh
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

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading consented shares...
        </div>
      ) : consents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No users have granted consent shares to your Verifier email yet.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {consents.map((grant) => {
            const title =
              grant.resourceType === 'DOCUMENT'
                ? grant.documentId?.title || 'Shared Document'
                : grant.credentialId?.title || 'Shared Credential';
            const isActive = grant.status === 'ACTIVE';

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
                        {grant.resourceType} · Owner: {grant.ownerId?.fullName} (
                        {grant.ownerId?.email})
                      </p>
                    </div>
                    <StatusBadge status={grant.status} />
                  </div>

                  <p className="mt-2 text-xs text-slate-600">Purpose: {grant.purpose}</p>

                  <dl className="mt-3 space-y-1 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Access count</dt>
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

                <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
                  {grant.resourceType === 'DOCUMENT' ? (
                    <Button
                      size="sm"
                      disabled={!isActive}
                      loading={busyId === grant.id}
                      onClick={() => handleDownloadDocument(grant)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Decrypt & Download
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      disabled={!isActive}
                      loading={busyId === grant.id}
                      onClick={() => handleInspectCredential(grant)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Inspect Disclosed Claims
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={Boolean(disclosedModal)}
        onClose={() => setDisclosedModal(null)}
        title={disclosedModal?.credential?.title || 'Disclosed Credential'}
        subtitle="Only user-approved attributes are disclosed; blinding salts remain private."
      >
        {disclosedModal && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
              <span className="font-medium text-slate-600">On-Chain Registry Status</span>
              <StatusBadge
                status={
                  disclosedModal.onChain?.active
                    ? 'VERIFIED'
                    : disclosedModal.onChain?.revoked
                      ? 'REVOKED'
                      : 'EXPIRED'
                }
                label={
                  disclosedModal.onChain?.active
                    ? 'ACTIVE ON-CHAIN'
                    : disclosedModal.onChain?.revoked
                      ? 'REVOKED'
                      : 'EXPIRED'
                }
              />
            </div>

            <div className="rounded-lg bg-slate-50 p-3">
              <p className="font-semibold text-slate-700">Disclosed Attributes</p>
              <pre className="mt-2 overflow-x-auto font-mono text-slate-800">
                {JSON.stringify(disclosedModal.disclosedAttributes, null, 2)}
              </pre>
            </div>

            <div className="rounded-lg bg-slate-50 p-3 text-slate-600">
              <p>Issuer: {disclosedModal.credential.issuerName}</p>
              <p className="mt-1 break-all font-mono">
                Commitment: {disclosedModal.credential.commitment}
              </p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
