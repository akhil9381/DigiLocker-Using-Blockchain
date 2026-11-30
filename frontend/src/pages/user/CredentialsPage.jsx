import { useState } from 'react';
import { Award, ShieldCheck } from 'lucide-react';
import * as credentialService from '../../services/credential.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import { useCredentials } from '../../hooks/useCredentials';
import { truncateAddress } from '../../utils/formatters';
import { Modal } from '../../components/common/Modal';
import { StatusBadge } from '../../components/common/StatusBadge';
import { CredentialCard } from '../../components/credentials/CredentialCard';
import { QrCredentialModal } from '../../components/credentials/QrCredentialModal';
import { ShareConsentModal } from '../../components/consent/ShareConsentModal';
import { ProofGeneratorModal } from '../../components/zkp/ProofGeneratorModal';

export function CredentialsPage() {
  const { credentials, params, setParams, loading, error, refresh } = useCredentials();
  const [verifyingId, setVerifyingId] = useState(null);
  const [banner, setBanner] = useState(null);
  const [inspected, setInspected] = useState(null);
  const [qrTarget, setQrTarget] = useState(null);
  const [proofTarget, setProofTarget] = useState(null);
  const [shareTarget, setShareTarget] = useState(null);

  async function handleVerifyOnChain(cred) {
    setVerifyingId(cred.id);
    setBanner(null);
    try {
      const result = await credentialService.getCredentialStatus(cred.id);
      const { onChain } = result;
      setBanner({
        type: onChain.active ? 'success' : 'error',
        message: onChain.active
          ? `Verified on-chain: "${cred.title}" is ACTIVE (Issuer: ${truncateAddress(onChain.issuer)}).`
          : `On-chain status for "${cred.title}": ${onChain.revoked ? 'REVOKED' : onChain.expired ? 'EXPIRED' : 'INACTIVE'}.`,
      });
      refresh();
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to query CredentialRegistry'),
      });
    } finally {
      setVerifyingId(null);
    }
  }

  async function handleInspect(cred) {
    setBanner(null);
    try {
      const detail = await credentialService.getCredential(cred.id);
      setInspected(detail);
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to decrypt credential claims'),
      });
    }
  }

  async function handleDownloadAttachment(cred) {
    setBanner(null);
    try {
      const res = await credentialService.downloadCredentialAttachment(
        cred.id,
        cred.attachmentFilename || 'certificate'
      );
      setBanner({
        type: 'success',
        message: `Decrypted & downloaded attached certificate "${res.filename}".`,
      });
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
          <h1 className="text-2xl font-bold text-slate-900">Verifiable Credentials</h1>
          <p className="mt-1 text-sm text-slate-600">
            Credentials issued to your DigiLocker wallet with live Ethereum integrity, QR
            verification references, and ZKP proving.
          </p>
        </div>

        <select
          value={params.status || ''}
          onChange={(e) => setParams((prev) => ({ ...prev, status: e.target.value, page: 1 }))}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
        >
          <option value="">All statuses</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="REVOKED">REVOKED</option>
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

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading your credentials...
        </div>
      ) : credentials.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Award className="mx-auto h-10 w-10 text-slate-400" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">No credentials yet</h3>
          <p className="mt-1 text-sm text-slate-500">
            Credentials issued to your account email by an authorized institution will appear here.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {credentials.map((cred) => (
            <CredentialCard
              key={cred.id}
              credential={cred}
              mode="USER"
              verifying={verifyingId === cred.id}
              onVerifyStatus={handleVerifyOnChain}
              onInspect={handleInspect}
              onShowQr={(target) => setQrTarget(target)}
              onDownloadAttachment={handleDownloadAttachment}
              onShare={(target) => setShareTarget(target)}
              onGenerateProof={(target) => setProofTarget(target)}
            />
          ))}
        </div>
      )}

      <QrCredentialModal
        credential={qrTarget}
        isOpen={Boolean(qrTarget)}
        onClose={() => setQrTarget(null)}
      />

      <ProofGeneratorModal
        credential={proofTarget}
        isOpen={Boolean(proofTarget)}
        onClose={() => setProofTarget(null)}
      />

      <ShareConsentModal
        isOpen={Boolean(shareTarget)}
        resourceType="CREDENTIAL"
        resource={shareTarget}
        onClose={() => setShareTarget(null)}
        onCreated={() =>
          setBanner({
            type: 'success',
            message: `Selective consent share created for "${shareTarget?.title}".`,
          })
        }
      />

      <Modal
        isOpen={Boolean(inspected)}
        onClose={() => setInspected(null)}
        title={inspected?.credential?.title || 'Credential Details'}
        subtitle="Encrypted claims decrypted with your holder identity key"
      >
        {inspected && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
              <span className="font-medium text-slate-600">On-Chain Validity</span>
              <StatusBadge
                status={
                  inspected.onChain.active
                    ? 'ACTIVE'
                    : inspected.onChain.revoked
                      ? 'REVOKED'
                      : 'EXPIRED'
                }
              />
            </div>

            {inspected.issuerSignature?.present && (
              <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
                <span className="font-medium text-slate-600">Issuer Digital Signature</span>
                <StatusBadge
                  status={inspected.issuerSignature.valid ? 'VERIFIED' : 'FAILURE'}
                  label={inspected.issuerSignature.valid ? 'ECDSA Verified' : 'Signature Mismatch'}
                />
              </div>
            )}

            <div className="rounded-lg bg-slate-50 p-3">
              <p className="font-semibold text-slate-700">Private Attributes</p>
              <pre className="mt-2 overflow-x-auto font-mono text-slate-800">
                {JSON.stringify(inspected.claims.attributes, null, 2)}
              </pre>
            </div>

            <div className="rounded-lg bg-slate-50 p-3">
              <p className="font-semibold text-slate-700">ZKP Scheme & Commitment</p>
              <p className="mt-1 font-mono text-slate-600">
                Scheme: {inspected.claims.zkpInputs?.commitmentScheme || 'POSEIDON_3'}
              </p>
              <p className="mt-1 break-all font-mono text-slate-600">
                Commitment: {inspected.credential.commitment}
              </p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
