import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, QrCode, ShieldCheck } from 'lucide-react';
import { truncateAddress } from '../../utils/formatters';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';

export function QrCredentialModal({ credential, isOpen, onClose }) {
  const [qrDataUrl, setQrDataUrl] = useState(null);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  const verificationRef = credential?.verificationRef;
  const qrPayload = verificationRef
    ? JSON.stringify({ type: 'DIGILOCKER_QR', ref: verificationRef })
    : '';

  useEffect(() => {
    if (!isOpen || !qrPayload) {
      setQrDataUrl(null);
      return undefined;
    }
    let active = true;
    setError(null);
    QRCode.toDataURL(qrPayload, {
      width: 280,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setError('Unable to generate QR code image.');
      });

    return () => {
      active = false;
    };
  }, [isOpen, qrPayload]);

  async function handleCopyRef() {
    if (!verificationRef) return;
    try {
      await navigator.clipboard.writeText(qrPayload);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable
    }
  }

  function handleDownloadPng() {
    if (!qrDataUrl) return;
    const anchor = document.createElement('a');
    anchor.href = qrDataUrl;
    anchor.download = `digilocker-qr-${verificationRef}.png`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Credential Verification QR Code"
      subtitle={credential?.title || 'Opaque blockchain verification reference'}
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-3 text-xs text-indigo-900">
          <div className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="h-4 w-4 text-indigo-600" />
            Privacy-First QR Reference
          </div>
          <p className="mt-1">
            This QR code contains only an opaque verification reference—no private claims, personal
            identities, or encryption keys are encoded inside it.
          </p>
        </div>

        {!verificationRef ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
            This legacy credential does not have a QR verification reference yet. Verifiers can
            still check its commitment hash:{' '}
            <span className="font-mono">{truncateAddress(credential?.commitment, 10, 8)}</span>
          </div>
        ) : error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            {error}
          </div>
        ) : (
          <div className="flex flex-col items-center space-y-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Credential Verification QR Code"
                  className="h-56 w-56 rounded-lg"
                />
              ) : (
                <div className="flex h-56 w-56 items-center justify-center text-xs text-slate-400">
                  <QrCode className="h-8 w-8 animate-pulse" />
                </div>
              )}
            </div>

            <div className="w-full rounded-lg bg-slate-50 px-3 py-2 text-center">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                Verification Reference
              </p>
              <p className="mt-0.5 break-all font-mono text-xs text-slate-800">{verificationRef}</p>
            </div>

            <div className="flex w-full justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={handleCopyRef}>
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied QR Payload' : 'Copy QR Payload'}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={!qrDataUrl}
                onClick={handleDownloadPng}
              >
                <Download className="h-3.5 w-3.5" />
                Download QR PNG
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
