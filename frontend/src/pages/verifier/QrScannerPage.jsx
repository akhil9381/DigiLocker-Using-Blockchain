import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, Download, Printer, QrCode, ShieldCheck, Upload, VideoOff } from 'lucide-react';
import * as credentialService from '../../services/credential.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import { formatDateTime, truncateAddress } from '../../utils/formatters';
import { Button } from '../../components/common/Button';
import { StatusBadge } from '../../components/common/StatusBadge';

function extractVerificationRef(rawInput) {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed?.ref) return String(parsed.ref).trim();
    } catch {
      // Fallback to raw input
    }
  }
  return trimmed;
}

export function QrScannerPage() {
  const [manualInput, setManualInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);

  function stopCamera() {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  useEffect(() => {
    return () => stopCamera();
  }, []);

  async function verifyRefValue(rawPayload) {
    const ref = extractVerificationRef(rawPayload);
    if (!/^[a-fA-F0-9]{16,64}$/.test(ref)) {
      setError('Invalid QR payload or verification reference (expected 32-char hex token).');
      return;
    }

    setError(null);
    setVerifying(true);
    try {
      const res = await credentialService.verifyByQrRef(ref);
      setResult(res);
    } catch (err) {
      setResult(null);
      setError(extractApiErrorMessage(err, 'QR verification failed'));
    } finally {
      setVerifying(false);
    }
  }

  async function startCameraScan() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access is unavailable in this browser. Upload a QR image instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);

      requestAnimationFrame(() => {
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute('playsinline', 'true');
        videoRef.current.play().catch(() => {});

        const scanFrame = () => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || !streamRef.current) return;
          if (video.readyState === video.HAVE_ENOUGH_DATA) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(imageData.data, imageData.width, imageData.height);
            if (code?.data) {
              stopCamera();
              setManualInput(code.data);
              verifyRefValue(code.data);
              return;
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };
        rafRef.current = requestAnimationFrame(scanFrame);
      });
    } catch {
      setError('Unable to access camera permission. Use QR image upload or paste the reference.');
    }
  }

  function handleImageUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const canvas = canvasRef.current;
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        if (!code?.data) {
          setError('No readable QR code was detected in the uploaded image.');
          return;
        }
        setManualInput(code.data);
        verifyRefValue(code.data);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setError('Unable to decode image file.');
    };
    img.src = objectUrl;
  }

  function handleDownloadReport() {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = `qr-verification-report-${result.verificationRef}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">QR Credential Scanner & Verifier</h1>
        <p className="mt-1 text-sm text-slate-600">
          Scan a holder&apos;s QR code via webcam, upload a QR PNG, or paste the verification
          reference to check blockchain status, issuer signature, and revocation without accessing
          PII.
        </p>
      </div>

      <canvas ref={canvasRef} className="hidden" />

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Scan or Import QR Code</h2>

          <div className="flex flex-wrap gap-2">
            {cameraActive ? (
              <Button size="sm" variant="danger" onClick={stopCamera}>
                <VideoOff className="h-4 w-4" />
                Stop Camera
              </Button>
            ) : (
              <Button size="sm" onClick={startCameraScan}>
                <Camera className="h-4 w-4" />
                Scan with Camera
              </Button>
            )}

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
              <Upload className="h-3.5 w-3.5" />
              Upload QR PNG / Image
              <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            </label>
          </div>

          {cameraActive && (
            <div className="overflow-hidden rounded-xl border border-slate-300 bg-slate-900">
              <video ref={videoRef} className="h-64 w-full object-cover" muted />
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              verifyRefValue(manualInput);
            }}
            className="space-y-3"
          >
            <label className="block text-xs font-medium text-slate-700">
              Or Paste QR JSON Payload / 32-Char Verification Reference
            </label>
            <textarea
              rows={3}
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder='{"type":"DIGILOCKER_QR","ref":"..."} or 32-hex reference'
              className="block w-full rounded-lg border border-slate-300 p-3 font-mono text-xs focus:border-indigo-500 focus:outline-none"
            />
            <div className="flex justify-end">
              <Button type="submit" loading={verifying}>
                <QrCode className="h-4 w-4" />
                Verify QR Reference
              </Button>
            </div>
          </form>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">Verification Result</h2>
            {result && (
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={handleDownloadReport}>
                  <Download className="h-3.5 w-3.5" />
                  Export JSON
                </Button>
                <Button size="sm" variant="secondary" onClick={() => window.print()}>
                  <Printer className="h-3.5 w-3.5" />
                  Print
                </Button>
              </div>
            )}
          </div>

          {!result ? (
            <div className="flex h-64 flex-col items-center justify-center text-center text-xs text-slate-500">
              <ShieldCheck className="mb-2 h-8 w-8 text-slate-300" />
              Scan or submit a QR reference to inspect live blockchain & issuer signature validity.
            </div>
          ) : (
            <div className="mt-4 space-y-4 text-xs">
              <div
                className={`flex items-center justify-between rounded-xl border p-3 ${
                  result.verified
                    ? 'border-emerald-200 bg-emerald-50/70'
                    : 'border-rose-200 bg-rose-50/70'
                }`}
              >
                <span className="font-semibold text-slate-900">Overall Authenticity</span>
                <StatusBadge
                  status={result.verified ? 'VERIFIED' : result.verdict}
                  label={result.verdict}
                />
              </div>

              <dl className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <dt className="text-slate-500">Credential Title</dt>
                  <dd className="font-medium text-slate-900">{result.credential?.title}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Type</dt>
                  <dd className="font-mono text-slate-800">{result.credential?.credentialType}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Issuing Institution</dt>
                  <dd className="font-medium text-slate-900">{result.credential?.issuerName}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Issuer Wallet</dt>
                  <dd className="font-mono text-slate-800">
                    {truncateAddress(result.credential?.issuerWallet, 10, 8)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Issuer ECDSA Signature</dt>
                  <dd className="font-semibold text-slate-800">
                    {!result.issuerSignature?.present
                      ? 'Not Attached'
                      : result.issuerSignature.valid
                        ? 'Cryptographically Verified'
                        : 'Invalid Signature'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Revocation Status</dt>
                  <dd className="font-semibold text-slate-800">
                    {result.onChain?.revoked
                      ? 'REVOKED'
                      : result.onChain?.expired
                        ? 'EXPIRED'
                        : 'Not Revoked (Active)'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">On-Chain Commitment</dt>
                  <dd className="font-mono text-slate-800">
                    {truncateAddress(result.credential?.commitment, 10, 8)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Issued Timestamp</dt>
                  <dd className="text-slate-800">{formatDateTime(result.credential?.issuedAt)}</dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
