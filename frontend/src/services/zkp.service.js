import * as snarkjs from 'snarkjs';
import apiClient from './apiClient';

const PROVER_ASSETS = Object.freeze({
  ageVerification: {
    wasm: '/zkp/ageVerification.wasm',
    zkey: '/zkp/ageVerification_final.zkey',
  },
  graduationYearVerification: {
    wasm: '/zkp/graduationYearVerification.wasm',
    zkey: '/zkp/graduationYearVerification_final.zkey',
  },
  cgpaVerification: {
    wasm: '/zkp/cgpaVerification.wasm',
    zkey: '/zkp/cgpaVerification_final.zkey',
  },
  degreeVerification: {
    wasm: '/zkp/degreeVerification.wasm',
    zkey: '/zkp/degreeVerification_final.zkey',
  },
  credentialValidity: {
    wasm: '/zkp/credentialValidity.wasm',
    zkey: '/zkp/credentialValidity_final.zkey',
  },
});

export async function generateBrowserProof(circuitName, circuitInput) {
  const assets = PROVER_ASSETS[circuitName];
  if (!assets) {
    throw new Error(`Unsupported ZKP circuit: ${circuitName}`);
  }

  const { proof, publicSignals } = await snarkjs.groth16.fullProve(
    circuitInput,
    assets.wasm,
    assets.zkey
  );

  return {
    circuitName,
    proof,
    publicSignals: publicSignals.map(String),
  };
}

export async function getCircuits() {
  const { data } = await apiClient.get('/zkp/circuits');
  return data.data.circuits;
}

export async function requestVerifierChallenge() {
  const { data } = await apiClient.post('/zkp/challenge');
  return data.data;
}

export async function verifyProof({ circuitName, proof, publicSignals, verifyOnChain = false }) {
  const { data } = await apiClient.post('/zkp/verify', {
    circuitName,
    proof,
    publicSignals,
    verifyOnChain,
  });
  return data.data;
}

export async function getVerificationHistory(params = {}) {
  const { data } = await apiClient.get('/zkp/history', { params });
  return {
    verifications: data.data.verifications,
    pagination: data.meta?.pagination,
  };
}

export async function getVerificationReport(verificationId) {
  const { data } = await apiClient.get(`/zkp/reports/${verificationId}`);
  return data.data.report;
}
