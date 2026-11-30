import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Layers, ShieldCheck } from 'lucide-react';
import * as credentialService from '../../services/credential.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import { useCredentials } from '../../hooks/useCredentials';
import { truncateAddress } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { WalletLinkCard } from '../../components/common/WalletLinkCard';
import { BulkIssueModal } from '../../components/credentials/BulkIssueModal';
import { CredentialCard } from '../../components/credentials/CredentialCard';
import { IssueCredentialForm } from '../../components/credentials/IssueCredentialForm';
import { RevocationModal } from '../../components/credentials/RevocationModal';

export function IssueCredentialPage() {
  const { credentials, loading, error: listError, refresh } = useCredentials();
  const [issuerStatus, setIssuerStatus] = useState(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [inspected, setInspected] = useState(null);

  const loadIssuerStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const status = await credentialService.getIssuerStatus();
      setIssuerStatus(status);
    } catch (err) {
      setIssuerStatus({ authorized: false, error: extractApiErrorMessage(err) });
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    loadIssuerStatus();
  }, [loadIssuerStatus]);

  async function handleInspect(credential) {
    try {
      const detail = await credentialService.getCredential(credential.id);
      setInspected(detail);
    } catch (err) {
      setBanner({ type: 'error', message: extractApiErrorMessage(err, 'Unable to load claims') });
    }
  }

  async function handleDownloadAttachment(credential) {
    try {
      await credentialService.downloadCredentialAttachment(
        credential.id,
        credential.attachmentFilename || 'certificate'
      );
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to download certificate attachment'),
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Credential Issuance & Revocation</h1>
          <p className="mt-1 text-sm text-slate-600">
            Sign, anchor verifiable credential commitments on Ethereum, and issue bulk batches.
          </p>
        </div>

        <Button
          variant="secondary"
          disabled={!issuerStatus?.authorized}
          onClick={() => setBulkOpen(true)}
        >
          <Layers className="h-4 w-4" />
          Bulk Issue CSV
        </Button>
      </div>

      {statusLoading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-500">
          Checking on-chain IssuerRegistry authorization...
        </div>
      ) : issuerStatus?.authorized ? (
        <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <div>
            <span className="font-semibold">Authorized On-Chain Issuer:</span>{' '}
            {issuerStatus.onChain?.name || 'Registered Institution'} (
            <span className="font-mono">{truncateAddress(issuerStatus.walletAddress)}</span>)
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">
                {issuerStatus?.approvalStatus === 'REJECTED'
                  ? 'Issuer Application Rejected'
                  : 'Wallet not yet authorized on IssuerRegistry.sol'}
              </p>
              <p className="mt-0.5 text-xs">
                {issuerStatus?.error ||
                  'Link your institutional MetaMask wallet and ask a Platform Administrator to approve & authorize your address on IssuerRegistry.'}
              </p>
            </div>
          </div>
          <WalletLinkCard />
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

      <IssueCredentialForm
        disabled={!issuerStatus?.authorized}
        onIssued={(created) => {
          setBanner({
            type: 'success',
            message: `Issued & signed "${created.title}" on-chain (tx: ${truncateAddress(created.issuanceTxHash, 10, 8)}).`,
          });
          refresh();
        }}
      />

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">Issued Credentials</h2>
          <button
            type="button"
            onClick={() => {
              loadIssuerStatus();
              refresh();
            }}
            className="text-xs font-medium text-indigo-600 hover:text-indigo-500"
          >
            Refresh
          </button>
        </div>

        {listError && (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {listError}
          </p>
        )}

        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading issued credentials...
          </div>
        ) : credentials.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            No credentials issued yet.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {credentials.map((cred) => (
              <CredentialCard
                key={cred.id}
                credential={cred}
                mode="ISSUER"
                onInspect={handleInspect}
                onDownloadAttachment={handleDownloadAttachment}
                onRevoke={(target) => setRevokeTarget(target)}
              />
            ))}
          </div>
        )}
      </div>

      <BulkIssueModal
        isOpen={bulkOpen}
        onClose={() => setBulkOpen(false)}
        onIssued={(createdList) => {
          setBanner({
            type: 'success',
            message: `Issued ${createdList.length} credentials in a single on-chain batch transaction.`,
          });
          refresh();
        }}
      />

      <RevocationModal
        credential={revokeTarget}
        isOpen={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        onRevoked={(updated) => {
          setBanner({
            type: 'success',
            message: `Revoked "${updated.title}" on-chain and synced status.`,
          });
          refresh();
        }}
      />

      <Modal
        isOpen={Boolean(inspected)}
        onClose={() => setInspected(null)}
        title={inspected?.credential?.title || 'Credential Claims'}
        subtitle="Decrypted issuer/holder attributes verified against CredentialRegistry.sol"
      >
        {inspected && (
          <div className="space-y-4 text-xs">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="font-semibold text-slate-700">Decrypted Attributes</p>
              <pre className="mt-2 overflow-x-auto font-mono text-slate-800">
                {JSON.stringify(inspected.claims.attributes, null, 2)}
              </pre>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="font-semibold text-slate-700">Live On-Chain State</p>
              <pre className="mt-2 overflow-x-auto font-mono text-slate-800">
                {JSON.stringify(inspected.onChain, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
