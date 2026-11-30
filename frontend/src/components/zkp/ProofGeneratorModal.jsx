import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react';
import * as credentialService from '../../services/credential.service';
import * as zkpService from '../../services/zkp.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import { useZkpProver } from '../../hooks/useZkpProver';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';

const ACADEMIC_CIRCUIT_OPTIONS = [
  {
    value: 'graduationYearVerification',
    label: 'Graduation Year Threshold (gradYear >= X)',
  },
  {
    value: 'cgpaVerification',
    label: 'CGPA Threshold (CGPA >= X.XX)',
  },
  {
    value: 'degreeVerification',
    label: 'Degree Possession Proof (Zero Disclosure)',
  },
];

function randomNumericNonce() {
  const arr = new Uint32Array(2);
  window.crypto.getRandomValues(arr);
  return String((BigInt(arr[0]) << 32n) + BigInt(arr[1]));
}

export function ProofGeneratorModal({ credential, isOpen, onClose }) {
  const {
    generating,
    error,
    proofBundle,
    generateAgeProof,
    generateGraduationYearProof,
    generateCgpaProof,
    generateDegreeProof,
    generateValidityProof,
    reset,
  } = useZkpProver();

  const [claimsData, setClaimsData] = useState(null);
  const [loadingClaims, setLoadingClaims] = useState(false);
  const [claimsError, setClaimsError] = useState(null);

  const [circuitName, setCircuitName] = useState('ageVerification');
  const [minAge, setMinAge] = useState(18);
  const [minGraduationYear, setMinGraduationYear] = useState(2022);
  const [minCgpa, setMinCgpa] = useState('8.0');
  const [verifierNonce, setVerifierNonce] = useState('123456789');
  const [copied, setCopied] = useState(false);
  const [selfVerifyResult, setSelfVerifyResult] = useState(null);
  const [verifying, setVerifying] = useState(false);

  const scheme = claimsData?.zkpInputs?.commitmentScheme;
  const isAcademic = scheme === 'POSEIDON_5_ACADEMIC';
  const isAgeCred = credential?.credentialType === 'AGE_VERIFICATION';

  const availableCircuits = useMemo(() => {
    if (isAgeCred) {
      return [{ value: 'ageVerification', label: 'Age Threshold Proof (age >= minAge)' }];
    }
    if (isAcademic) {
      return ACADEMIC_CIRCUIT_OPTIONS;
    }
    return [
      { value: 'credentialValidity', label: 'Credential Possession & Nonce Proof' },
    ];
  }, [isAgeCred, isAcademic]);

  useEffect(() => {
    if (!isOpen || !credential) return undefined;
    let active = true;
    reset();
    setSelfVerifyResult(null);
    setClaimsError(null);
    setLoadingClaims(true);

    credentialService
      .getCredential(credential.id)
      .then((res) => {
        if (!active) return;
        setClaimsData(res.claims);
        const loadedScheme = res.claims?.zkpInputs?.commitmentScheme;
        if (credential.credentialType === 'AGE_VERIFICATION') {
          setCircuitName('ageVerification');
        } else if (loadedScheme === 'POSEIDON_5_ACADEMIC') {
          setCircuitName('cgpaVerification');
        } else {
          setCircuitName('credentialValidity');
        }
      })
      .catch((err) => {
        if (active) setClaimsError(extractApiErrorMessage(err, 'Failed to load credential claims'));
      })
      .finally(() => {
        if (active) setLoadingClaims(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, credential, reset]);

  async function handleGenerate(e) {
    e.preventDefault();
    if (!claimsData) return;
    setSelfVerifyResult(null);

    if (circuitName === 'ageVerification') {
      await generateAgeProof({ claims: claimsData, minAge: Number(minAge) });
    } else if (circuitName === 'graduationYearVerification') {
      await generateGraduationYearProof({
        claims: claimsData,
        minGraduationYear: Number(minGraduationYear),
        verifierNonce,
      });
    } else if (circuitName === 'cgpaVerification') {
      await generateCgpaProof({
        claims: claimsData,
        minCgpa: Number(minCgpa),
        verifierNonce,
      });
    } else if (circuitName === 'degreeVerification') {
      await generateDegreeProof({ claims: claimsData, verifierNonce });
    } else {
      await generateValidityProof({ claims: claimsData, verifierNonce });
    }
  }

  async function handleCopyJson() {
    if (!proofBundle) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(proofBundle, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable
    }
  }

  function handleDownloadJson() {
    if (!proofBundle) return;
    const blob = new Blob([JSON.stringify(proofBundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = `${proofBundle.circuitName}-proof.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function handleSelfVerify() {
    if (!proofBundle) return;
    setVerifying(true);
    try {
      const res = await zkpService.verifyProof({
        ...proofBundle,
        verifyOnChain: true,
      });
      setSelfVerifyResult(res);
    } catch (err) {
      setSelfVerifyResult({
        valid: false,
        verdict: 'ERROR',
        reason: extractApiErrorMessage(err, 'Verification failed'),
      });
    } finally {
      setVerifying(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !generating && onClose?.()}
      title="Generate Zero-Knowledge Proof"
      subtitle="Computed locally in your browser using Groth16 WebAssembly — private attributes never leave your device."
    >
      {loadingClaims ? (
        <p className="py-6 text-center text-sm text-slate-500">
          Decrypting your credential claims for local witness generation...
        </p>
      ) : claimsError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {claimsError}
        </div>
      ) : (
        <form onSubmit={handleGenerate} className="space-y-4">
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-3 text-xs text-indigo-900">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldCheck className="h-4 w-4 text-indigo-600" />
              Zero-Knowledge Privacy Guarantee
            </div>
            <p className="mt-1">
              Only the mathematical proof and public commitment leave your browser. Your private
              attributes and blinding salt remain strictly local.
            </p>
          </div>

          {availableCircuits.length > 1 && (
            <div>
              <label className="block text-sm font-medium text-slate-700">Proof Claim Type</label>
              <select
                value={circuitName}
                onChange={(e) => {
                  setCircuitName(e.target.value);
                  setSelfVerifyResult(null);
                  reset();
                }}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                {availableCircuits.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {circuitName === 'ageVerification' && (
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Minimum Age Threshold to Prove
              </label>
              <input
                type="number"
                min={1}
                max={150}
                value={minAge}
                onChange={(e) => setMinAge(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <p className="mt-1 text-xs text-slate-500">
                Proves age &gt;= {minAge} without disclosing birthYear (
                {claimsData?.attributes?.birthYear}).
              </p>
            </div>
          )}

          {circuitName === 'graduationYearVerification' && (
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Minimum Graduation Year to Prove
              </label>
              <input
                type="number"
                min={1950}
                max={2100}
                value={minGraduationYear}
                onChange={(e) => setMinGraduationYear(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <p className="mt-1 text-xs text-slate-500">
                Proves graduationYear &gt;= {minGraduationYear} without revealing your exact year (
                {claimsData?.attributes?.graduationYear}).
              </p>
            </div>
          )}

          {circuitName === 'cgpaVerification' && (
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Minimum CGPA Threshold to Prove (0 - 10)
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                max={10}
                value={minCgpa}
                onChange={(e) => setMinCgpa(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <p className="mt-1 text-xs text-slate-500">
                Proves CGPA &gt;= {minCgpa} without revealing exact CGPA (
                {claimsData?.attributes?.cgpa ?? claimsData?.attributes?.gpa}).
              </p>
            </div>
          )}

          {circuitName !== 'ageVerification' && (
            <div>
              <div className="flex items-center justify-between">
                <label className="block text-sm font-medium text-slate-700">
                  Verifier Anti-Replay Nonce
                </label>
                <button
                  type="button"
                  onClick={() => setVerifierNonce(randomNumericNonce())}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500"
                >
                  <RefreshCw className="h-3 w-3" />
                  Randomize
                </button>
              </div>
              <input
                type="text"
                value={verifierNonce}
                onChange={(e) => setVerifierNonce(e.target.value)}
                placeholder="Paste numeric nonce from verifier"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          {error && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </p>
          )}

          <div className="flex justify-end">
            <Button type="submit" loading={generating}>
              <Sparkles className="h-4 w-4" />
              Generate Proof in Browser
            </Button>
          </div>

          {proofBundle && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Generated Groth16 Proof Bundle ({proofBundle.circuitName})
                </span>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="secondary" onClick={handleCopyJson}>
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy JSON'}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={handleDownloadJson}>
                    <Download className="h-3.5 w-3.5" />
                    Save
                  </Button>
                </div>
              </div>

              <pre className="max-h-36 overflow-auto rounded-lg bg-white p-2 font-mono text-[11px] text-slate-700">
                {JSON.stringify(proofBundle, null, 2)}
              </pre>

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-slate-500">
                  Share this JSON bundle with any Verifier, or run a self-check:
                </span>
                <Button size="sm" variant="secondary" loading={verifying} onClick={handleSelfVerify}>
                  Test Verification
                </Button>
              </div>

              {selfVerifyResult && (
                <div className="flex items-center justify-between rounded-lg bg-white p-2.5 text-xs">
                  <span className="text-slate-700">{selfVerifyResult.reason}</span>
                  <StatusBadge
                    status={selfVerifyResult.valid ? 'VERIFIED' : 'FAILURE'}
                    label={selfVerifyResult.verdict}
                  />
                </div>
              )}
            </div>
          )}
        </form>
      )}
    </Modal>
  );
}
