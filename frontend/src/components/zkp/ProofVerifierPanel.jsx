import { useState } from 'react';
import { Download, RefreshCw, ShieldCheck, Upload } from 'lucide-react';
import * as zkpService from '../../services/zkp.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import { truncateAddress } from '../../utils/formatters';
import { Button } from '../common/Button';
import { StatusBadge } from '../common/StatusBadge';

export function ProofVerifierPanel({ onVerified }) {
  const [challenge, setChallenge] = useState(null);
  const [payloadText, setPayloadText] = useState('');
  const [verifyOnChain, setVerifyOnChain] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  async function handleGenerateNonce() {
    setError(null);
    try {
      const ch = await zkpService.requestVerifierChallenge();
      setChallenge(ch);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to generate verifier nonce'));
    }
  }

  function handleFileImport(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setPayloadText(String(reader.result || ''));
    reader.readAsText(file);
  }

  async function handleVerify(e) {
    e.preventDefault();
    setError(null);
    setResult(null);

    let parsed;
    try {
      parsed = JSON.parse(payloadText);
    } catch {
      setError('Paste a valid JSON proof bundle exported by the holder.');
      return;
    }

    if (!parsed.circuitName || !parsed.proof || !parsed.publicSignals) {
      setError('Proof bundle must include circuitName, proof, and publicSignals.');
      return;
    }

    setVerifying(true);
    try {
      const verification = await zkpService.verifyProof({
        circuitName: parsed.circuitName,
        proof: parsed.proof,
        publicSignals: parsed.publicSignals,
        verifyOnChain,
      });
      setResult(verification);
      onVerified?.(verification);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'ZKP verification request failed'));
    } finally {
      setVerifying(false);
    }
  }

  async function handleDownloadReport() {
    if (!result?.verificationId) return;
    try {
      const report = await zkpService.getVerificationReport(result.verificationId);
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      try {
        const a = document.createElement('a');
        a.href = url;
        a.download = `zkp-verification-report-${result.verificationId}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch {
      // Ignore transient download error
    }
  }

  return (
    <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Zero-Knowledge Proof Verifier (All 5 Circuits)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Validates Groth16 proofs for Age, Graduation Year, CGPA, Degree Possession, and
            Credential Validity against CredentialRegistry.sol.
          </p>
        </div>

        <Button size="sm" variant="secondary" onClick={handleGenerateNonce}>
          <RefreshCw className="h-3.5 w-3.5" />
          Generate Challenge Nonce
        </Button>
      </div>

      {challenge && (
        <div className="rounded-lg border border-indigo-100 bg-indigo-50/70 px-3 py-2 text-xs text-indigo-900">
          <span className="font-semibold">Fresh Anti-Replay Nonce:</span>{' '}
          <span className="font-mono">{challenge.verifierNonce}</span>
        </div>
      )}

      <form onSubmit={handleVerify} className="space-y-4">
        <div>
          <div className="flex items-center justify-between">
            <label className="block text-sm font-medium text-slate-700">
              Holder Proof Bundle JSON
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-500">
              <Upload className="h-3.5 w-3.5" />
              Import .json file
              <input
                type="file"
                accept="application/json"
                onChange={handleFileImport}
                className="hidden"
              />
            </label>
          </div>
          <textarea
            rows={7}
            value={payloadText}
            onChange={(e) => setPayloadText(e.target.value)}
            placeholder='{"circuitName":"cgpaVerification","proof":{...},"publicSignals":[...]}'
            className="mt-1 block w-full rounded-lg border border-slate-300 p-3 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={verifyOnChain}
            onChange={(e) => setVerifyOnChain(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          Also execute on-chain `Groth16Verifier.verifyProof(...)` smart contract check
        </label>

        {error && (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        )}

        <div className="flex justify-end">
          <Button type="submit" loading={verifying}>
            <ShieldCheck className="h-4 w-4" />
            Verify Proof & On-Chain Status
          </Button>
        </div>
      </form>

      {result && (
        <div
          className={`space-y-3 rounded-xl border p-4 text-xs ${
            result.valid
              ? 'border-emerald-200 bg-emerald-50/60'
              : 'border-rose-200 bg-rose-50/60'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900">{result.reason}</span>
            <div className="flex items-center gap-2">
              <StatusBadge
                status={result.valid ? 'VERIFIED' : 'FAILURE'}
                label={result.verdict}
              />
              {result.verificationId && (
                <Button size="sm" variant="secondary" onClick={handleDownloadReport}>
                  <Download className="h-3.5 w-3.5" />
                  Report JSON
                </Button>
              )}
            </div>
          </div>

          <dl className="grid gap-2 sm:grid-cols-2">
            <div>
              <dt className="text-slate-500">Circuit</dt>
              <dd className="font-mono text-slate-800">{result.circuitName}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Credential Commitment</dt>
              <dd className="font-mono text-slate-800">
                {truncateAddress(result.commitment, 10, 8)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Groth16 Math Check</dt>
              <dd className="font-semibold text-slate-800">
                {result.zkpValid ? 'Passed' : 'Failed'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">On-Chain Groth16Verifier</dt>
              <dd className="font-semibold text-slate-800">
                {result.onChainProofVerified === null
                  ? 'Skipped'
                  : result.onChainProofVerified
                    ? 'Verified on EVM'
                    : 'Rejected on EVM'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Public Claim Summary</dt>
              <dd className="font-mono text-slate-800">{JSON.stringify(result.claimSummary)}</dd>
            </div>
            {result.credential && (
              <div>
                <dt className="text-slate-500">Issuing Institution</dt>
                <dd className="text-slate-800">
                  {result.credential.issuerName}
                  {result.issuerSignature?.present && (
                    <span className="ml-1.5 text-emerald-700">
                      ({result.issuerSignature.valid ? 'ECDSA Signed' : 'Bad Signature'})
                    </span>
                  )}
                </dd>
              </div>
            )}
          </dl>
        </div>
      )}
    </div>
  );
}
