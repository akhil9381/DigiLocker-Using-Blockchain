import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  QrCode,
  Share2,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { CREDENTIAL_TYPE_LABELS } from '../../utils/constants';
import { formatDateTime, truncateAddress } from '../../utils/formatters';
import { Button } from '../common/Button';
import { StatusBadge } from '../common/StatusBadge';

export function CredentialCard({
  credential,
  mode = 'USER',
  onInspect,
  onVerifyStatus,
  onShowQr,
  onDownloadAttachment,
  onGenerateProof,
  onShare,
  onRevoke,
  verifying = false,
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopyCommitment() {
    try {
      await navigator.clipboard.writeText(credential.commitment);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API unavailable
    }
  }

  return (
    <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{credential.title}</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {CREDENTIAL_TYPE_LABELS[credential.credentialType] || credential.credentialType}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {credential.documentRequestId && (
              <StatusBadge status="ISSUER_ISSUED" label="Issuer Issued" />
            )}
            {credential.issuerSignature && (
              <StatusBadge status="VERIFIED" label="Signed" />
            )}
            <StatusBadge status={credential.status} />
          </div>
        </div>

        <dl className="mt-4 space-y-1.5 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
          {mode === 'ISSUER' && credential.subjectId && (
            <div className="flex items-center justify-between gap-2">
              <dt className="font-medium text-slate-500">Holder</dt>
              <dd className="text-slate-800">
                {credential.subjectId.fullName || credential.subjectId.email}
              </dd>
            </div>
          )}
          {mode === 'USER' && (
            <div className="flex items-center justify-between gap-2">
              <dt className="font-medium text-slate-500">Issuer</dt>
              <dd className="text-slate-800">{credential.issuerName}</dd>
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <dt className="font-medium text-slate-500">Commitment</dt>
            <dd className="flex items-center gap-1.5 font-mono text-slate-800">
              <span>{truncateAddress(credential.commitment, 10, 8)}</span>
              <button
                type="button"
                onClick={handleCopyCommitment}
                title="Copy full commitment hash"
                className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="font-medium text-slate-500">Issuance Tx</dt>
            <dd className="font-mono text-slate-800">
              {truncateAddress(credential.issuanceTxHash, 8, 6)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="font-medium text-slate-500">Issued</dt>
            <dd>{formatDateTime(credential.issuedAt)}</dd>
          </div>
          {credential.expiresAt && (
            <div className="flex items-center justify-between gap-2">
              <dt className="font-medium text-slate-500">Expires</dt>
              <dd>{formatDateTime(credential.expiresAt)}</dd>
            </div>
          )}
          {credential.status === 'REVOKED' && credential.revocationReason && (
            <div className="flex items-center justify-between gap-2 text-rose-700">
              <dt className="font-medium">Reason</dt>
              <dd className="truncate">{credential.revocationReason}</dd>
            </div>
          )}
        </dl>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
        {onVerifyStatus && (
          <Button
            size="sm"
            variant="secondary"
            loading={verifying}
            onClick={() => onVerifyStatus(credential)}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Verify On-Chain
          </Button>
        )}
        {onInspect && (
          <Button size="sm" variant="secondary" onClick={() => onInspect(credential)}>
            <Eye className="h-3.5 w-3.5" />
            Inspect Claims
          </Button>
        )}
        {credential.attachmentIpfsCid && onDownloadAttachment && (
          <Button size="sm" variant="secondary" onClick={() => onDownloadAttachment(credential)}>
            <Download className="h-3.5 w-3.5" />
            Certificate File
          </Button>
        )}
        {mode === 'USER' && credential.verificationRef && onShowQr && (
          <Button size="sm" variant="secondary" onClick={() => onShowQr(credential)}>
            <QrCode className="h-3.5 w-3.5" />
            QR Code
          </Button>
        )}
        {mode === 'USER' && credential.status === 'ACTIVE' && onShare && (
          <Button size="sm" variant="secondary" onClick={() => onShare(credential)}>
            <Share2 className="h-3.5 w-3.5" />
            Share
          </Button>
        )}
        {mode === 'USER' && credential.status === 'ACTIVE' && onGenerateProof && (
          <Button size="sm" variant="primary" onClick={() => onGenerateProof(credential)}>
            <Sparkles className="h-3.5 w-3.5" />
            Generate ZKP
          </Button>
        )}
        {mode === 'ISSUER' && credential.status === 'ACTIVE' && onRevoke && (
          <Button size="sm" variant="danger" onClick={() => onRevoke(credential)}>
            <XCircle className="h-3.5 w-3.5" />
            Revoke
          </Button>
        )}
      </div>
    </div>
  );
}
