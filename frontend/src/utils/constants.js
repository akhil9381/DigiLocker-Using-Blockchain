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
    description: 'Organizations verifying ZKP claims, QR codes, and user-consented shares.',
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
  ADMIN: '/admin/dashboard',
});

export const EXPECTED_CHAIN_ID = Number(import.meta?.env?.VITE_CHAIN_ID || 31337);
export const EXPECTED_NETWORK_NAME = import.meta?.env?.VITE_NETWORK_NAME || 'localhost';

export const DOCUMENT_CATEGORIES = Object.freeze([
  'IDENTITY',
  'EDUCATION',
  'EMPLOYMENT',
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

export const CREDENTIAL_TYPES = [
  {
    value: 'AGE_VERIFICATION',
    label: 'Age Verification Credential',
    description: 'ZKP-ready identity credential binding birthYear for age threshold proofs.',
    fields: [
      { key: 'fullName', label: 'Holder Full Name', type: 'text', placeholder: 'Alice Citizen' },
      { key: 'birthYear', label: 'Birth Year', type: 'number', placeholder: '2001' },
      { key: 'country', label: 'Country', type: 'text', placeholder: 'India' },
    ],
  },
  {
    value: 'DEGREE_CERTIFICATE',
    label: 'Academic Degree Certificate',
    description:
      'Poseidon(5) academic credential supporting ZKP proofs for Graduation Year, CGPA threshold, and Degree possession.',
    fields: [
      { key: 'degree', label: 'Degree Title', type: 'text', placeholder: 'B.Tech Computer Science' },
      { key: 'graduationYear', label: 'Graduation Year', type: 'number', placeholder: '2025' },
      { key: 'cgpa', label: 'CGPA (0 - 10)', type: 'number', step: '0.01', placeholder: '8.85' },
    ],
  },
  {
    value: 'MARKSHEET',
    label: 'Academic Marksheet / Transcript',
    description:
      'Official semester/final marksheet supporting Poseidon(5) ZKP proofs for CGPA and Graduation Year.',
    fields: [
      { key: 'degree', label: 'Program / Major', type: 'text', placeholder: 'B.Tech ECE' },
      { key: 'semester', label: 'Semester / Term', type: 'text', placeholder: 'Semester 8' },
      { key: 'graduationYear', label: 'Graduation Year', type: 'number', placeholder: '2025' },
      { key: 'cgpa', label: 'CGPA (0 - 10)', type: 'number', step: '0.01', placeholder: '8.40' },
    ],
  },
  {
    value: 'ENROLLMENT_CERTIFICATE',
    label: 'Student Enrollment Credential',
    description: 'Institution enrollment verification credential anchored on-chain.',
    fields: [
      { key: 'program', label: 'Program', type: 'text', placeholder: 'B.Tech Computer Science' },
      { key: 'enrollmentNumber', label: 'Enrollment ID', type: 'text', placeholder: 'NIT-2025-042' },
      { key: 'admissionYear', label: 'Admission Year', type: 'number', placeholder: '2022' },
    ],
  },
  {
    value: 'IDENTITY_CARD',
    label: 'Digital Identity Card',
    description: 'Government-issued verifiable identity attribute credential.',
    fields: [
      { key: 'documentNumber', label: 'ID Reference Number', type: 'text', placeholder: 'ID-2026-8841' },
      { key: 'birthYear', label: 'Birth Year', type: 'number', placeholder: '2000' },
      { key: 'nationality', label: 'Nationality', type: 'text', placeholder: 'Indian' },
    ],
  },
  {
    value: 'EMPLOYMENT_PROOF',
    label: 'Employment Proof',
    description: 'Employer-verified role and tenure credential.',
    fields: [
      { key: 'employer', label: 'Organization', type: 'text', placeholder: 'Acme Corp' },
      { key: 'roleTitle', label: 'Role / Designation', type: 'text', placeholder: 'Software Engineer' },
      { key: 'startYear', label: 'Start Year', type: 'number', placeholder: '2025' },
    ],
  },
  {
    value: 'RESIDENCY_PROOF',
    label: 'Residency Proof',
    description: 'Municipal or institutional residency verification.',
    fields: [
      { key: 'city', label: 'City', type: 'text', placeholder: 'Bengaluru' },
      { key: 'state', label: 'State / Region', type: 'text', placeholder: 'Karnataka' },
      { key: 'postalCode', label: 'Postal Code', type: 'text', placeholder: '560001' },
    ],
  },
];

export const CREDENTIAL_TYPE_LABELS = Object.freeze(
  Object.fromEntries(CREDENTIAL_TYPES.map((t) => [t.value, t.label]))
);
