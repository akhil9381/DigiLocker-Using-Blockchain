export const ROLES = Object.freeze({
  USER: 'USER',
  ISSUER: 'ISSUER',
  VERIFIER: 'VERIFIER',
  ADMIN: 'ADMIN',
});

export const SELF_REGISTER_ROLES = [
  {
    value: ROLES.USER,
    label: 'Citizen / Holder',
    description: 'Store encrypted documents, receive credentials, and generate ZKP proofs.',
  },
  {
    value: ROLES.ISSUER,
    label: 'Authorized Issuer',
    description: 'Universities or agencies that issue and revoke verifiable credentials.',
  },
  {
    value: ROLES.VERIFIER,
    label: 'Verifier',
    description: 'Organizations verifying ZKP claims and user-consented shares.',
  },
];

export const ROLE_LABELS = Object.freeze({
  USER: 'Citizen / Holder',
  ISSUER: 'Institution Issuer',
  VERIFIER: 'Verifier',
  ADMIN: 'Administrator',
});

export const ROLE_HOME_ROUTES = Object.freeze({
  USER: '/user/dashboard',
  ISSUER: '/issuer/dashboard',
  VERIFIER: '/verifier/dashboard',
  ADMIN: '/audit',
});

export const EXPECTED_CHAIN_ID = Number(import.meta?.env?.VITE_CHAIN_ID || 31337);
export const EXPECTED_NETWORK_NAME = import.meta?.env?.VITE_NETWORK_NAME || 'localhost';

export const DOCUMENT_CATEGORIES = Object.freeze([
  'IDENTITY',
  'EDUCATION',
  'FINANCIAL',
  'MEDICAL',
  'LEGAL',
  'OTHER',
]);

export const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024;

export const ALLOWED_DOCUMENT_TYPES = Object.freeze([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'application/json',
]);
