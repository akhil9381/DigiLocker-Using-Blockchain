import { useCallback, useState } from 'react';
import * as zkpService from '../services/zkp.service';

export function useZkpProver() {
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState(null);
  const [proofBundle, setProofBundle] = useState(null);

  const reset = useCallback(() => {
    setError(null);
    setProofBundle(null);
  }, []);

  const runProver = useCallback(async (circuitName, input, fallbackMsg) => {
    setGenerating(true);
    setError(null);
    try {
      const bundle = await zkpService.generateBrowserProof(circuitName, input);
      setProofBundle(bundle);
      return bundle;
    } catch (err) {
      const msg = err?.message || fallbackMsg;
      setError(msg);
      throw err;
    } finally {
      setGenerating(false);
    }
  }, []);

  const generateAgeProof = useCallback(
    async ({ claims, minAge = 18, currentYear }) => {
      const birthYear = claims?.attributes?.birthYear;
      if (!birthYear) {
        throw new Error('This credential does not include a birthYear attribute.');
      }
      const resolvedYear = Number(currentYear || new Date().getUTCFullYear());
      return runProver(
        'ageVerification',
        {
          birthYear: String(birthYear),
          salt: String(claims.salt),
          currentYear: String(resolvedYear),
          minAge: String(minAge),
          schemaField: String(claims.zkpInputs.schemaField),
          credentialCommitment: String(claims.zkpInputs.commitmentDecimal),
        },
        'Failed to generate Groth16 age proof in browser'
      );
    },
    [runProver]
  );

  const generateGraduationYearProof = useCallback(
    async ({ claims, minGraduationYear = 2020, verifierNonce }) => {
      if (claims?.zkpInputs?.commitmentScheme !== 'POSEIDON_5_ACADEMIC') {
        throw new Error('This credential does not use an academic Poseidon(5) commitment.');
      }
      const cleanNonce = String(verifierNonce || '').trim();
      if (!/^\d+$/.test(cleanNonce)) {
        throw new Error('Verifier nonce must be a numeric challenge value.');
      }
      return runProver(
        'graduationYearVerification',
        {
          graduationYear: String(claims.zkpInputs.graduationYear),
          cgpaScaled: String(claims.zkpInputs.cgpaScaled),
          degreeHashField: String(claims.zkpInputs.degreeHashField),
          salt: String(claims.salt),
          minGraduationYear: String(minGraduationYear),
          schemaField: String(claims.zkpInputs.schemaField),
          credentialCommitment: String(claims.zkpInputs.commitmentDecimal),
          verifierNonce: cleanNonce,
        },
        'Failed to generate Groth16 graduation year proof in browser'
      );
    },
    [runProver]
  );

  const generateCgpaProof = useCallback(
    async ({ claims, minCgpa = 8.0, verifierNonce }) => {
      if (claims?.zkpInputs?.commitmentScheme !== 'POSEIDON_5_ACADEMIC') {
        throw new Error('This credential does not use an academic Poseidon(5) commitment.');
      }
      const parsedMin = Number(minCgpa);
      if (!Number.isFinite(parsedMin) || parsedMin < 0 || parsedMin > 10) {
        throw new Error('Minimum CGPA threshold must be between 0 and 10.');
      }
      const cleanNonce = String(verifierNonce || '').trim();
      if (!/^\d+$/.test(cleanNonce)) {
        throw new Error('Verifier nonce must be a numeric challenge value.');
      }
      return runProver(
        'cgpaVerification',
        {
          graduationYear: String(claims.zkpInputs.graduationYear),
          cgpaScaled: String(claims.zkpInputs.cgpaScaled),
          degreeHashField: String(claims.zkpInputs.degreeHashField),
          salt: String(claims.salt),
          minCgpaScaled: String(Math.round(parsedMin * 100)),
          schemaField: String(claims.zkpInputs.schemaField),
          credentialCommitment: String(claims.zkpInputs.commitmentDecimal),
          verifierNonce: cleanNonce,
        },
        'Failed to generate Groth16 CGPA proof in browser'
      );
    },
    [runProver]
  );

  const generateDegreeProof = useCallback(
    async ({ claims, verifierNonce }) => {
      if (claims?.zkpInputs?.commitmentScheme !== 'POSEIDON_5_ACADEMIC') {
        throw new Error('This credential does not use an academic Poseidon(5) commitment.');
      }
      const cleanNonce = String(verifierNonce || '').trim();
      if (!/^\d+$/.test(cleanNonce)) {
        throw new Error('Verifier nonce must be a numeric challenge value.');
      }
      return runProver(
        'degreeVerification',
        {
          graduationYear: String(claims.zkpInputs.graduationYear),
          cgpaScaled: String(claims.zkpInputs.cgpaScaled),
          degreeHashField: String(claims.zkpInputs.degreeHashField),
          salt: String(claims.salt),
          schemaField: String(claims.zkpInputs.schemaField),
          credentialCommitment: String(claims.zkpInputs.commitmentDecimal),
          verifierNonce: cleanNonce,
        },
        'Failed to generate Groth16 degree possession proof in browser'
      );
    },
    [runProver]
  );

  const generateValidityProof = useCallback(
    async ({ claims, verifierNonce }) => {
      const cleanNonce = String(verifierNonce || '').trim();
      if (!/^\d+$/.test(cleanNonce)) {
        throw new Error('Verifier nonce must be a numeric challenge value.');
      }
      return runProver(
        'credentialValidity',
        {
          attributeHash: String(claims.zkpInputs.primaryValue),
          salt: String(claims.salt),
          schemaField: String(claims.zkpInputs.schemaField),
          credentialCommitment: String(claims.zkpInputs.commitmentDecimal),
          verifierNonce: cleanNonce,
        },
        'Failed to generate Groth16 validity proof in browser'
      );
    },
    [runProver]
  );

  return {
    generating,
    error,
    proofBundle,
    generateAgeProof,
    generateGraduationYearProof,
    generateCgpaProof,
    generateDegreeProof,
    generateValidityProof,
    reset,
  };
}
