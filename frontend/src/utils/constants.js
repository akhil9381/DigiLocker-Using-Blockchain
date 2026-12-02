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

export const INSTITUTION_TYPES = [
  { value: 'UNIVERSITY', label: 'University' },
  { value: 'COLLEGE', label: 'College / Institute' },
  { value: 'GOVERNMENT', label: 'Government Agency' },
  { value: 'EMPLOYER', label: 'Employer / Corporation' },
  { value: 'ORGANIZATION', label: 'Registered Organization' },
  { value: 'OTHER', label: 'Other Institution' },
];

export const DOCUMENT_SOURCES = Object.freeze({
  HOLDER_UPLOADED: 'HOLDER_UPLOADED',
  ISSUER_ISSUED: 'ISSUER_ISSUED',
});

export const DOCUMENT_SOURCE_LABELS = Object.freeze({
  HOLDER_UPLOADED: 'Holder Uploaded',
  ISSUER_ISSUED: 'Issuer Issued',
});

export const DOCUMENT_REQUEST_STATUS_LIST = Object.freeze([
  'PENDING',
  'UNDER_REVIEW',
  'ADDITIONAL_INFO_REQUIRED',
  'APPROVED',
  'REJECTED',
  'ISSUED',
  'CANCELLED',
]);

export const DOCUMENT_REQUEST_STATUS_LABELS = Object.freeze({
  PENDING: 'Pending',
  UNDER_REVIEW: 'Under Review',
  ADDITIONAL_INFO_REQUIRED: 'Additional Information Required',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  ISSUED: 'Issued',
  CANCELLED: 'Cancelled',
});

export const DOCUMENT_REQUEST_TEMPLATES = Object.freeze({
  DEGREE_CERTIFICATE: {
    defaultCategory: 'EDUCATION',
    identificationFields: [
      { key: 'rollNumber', label: 'Roll Number', required: true, placeholder: 'NIT21CS042' },
      {
        key: 'registrationNumber',
        label: 'Registration Number',
        required: true,
        placeholder: 'REG-2021-0421',
      },
      {
        key: 'enrollmentNumber',
        label: 'Enrollment Number (Optional)',
        required: false,
        placeholder: 'ENR-2021-8842',
      },
    ],
    supportingFields: [
      {
        key: 'universityName',
        label: 'University / Institution Name',
        type: 'text',
        required: true,
        placeholder: 'National Institute of Technology',
      },
      {
        key: 'studentName',
        label: 'Student Name (on Record)',
        type: 'text',
        required: true,
        placeholder: 'Alice Citizen',
      },
      {
        key: 'degree',
        label: 'Degree',
        type: 'text',
        required: true,
        placeholder: 'B.Tech',
      },
      {
        key: 'branch',
        label: 'Branch / Specialization',
        type: 'text',
        required: true,
        placeholder: 'Computer Science & Engineering',
      },
      {
        key: 'graduationYear',
        label: 'Graduation Year',
        type: 'number',
        required: true,
        placeholder: '2025',
      },
    ],
  },
  MARKSHEET: {
    defaultCategory: 'EDUCATION',
    identificationFields: [
      { key: 'rollNumber', label: 'Roll Number', required: true, placeholder: 'NIT21CS042' },
      {
        key: 'registrationNumber',
        label: 'Registration Number',
        required: true,
        placeholder: 'REG-2021-0421',
      },
    ],
    supportingFields: [
      {
        key: 'universityName',
        label: 'University / Institution Name',
        type: 'text',
        required: true,
        placeholder: 'National Institute of Technology',
      },
      {
        key: 'semester',
        label: 'Semester / Term',
        type: 'text',
        required: true,
        placeholder: 'Semester 8',
      },
      {
        key: 'examinationYear',
        label: 'Examination Year',
        type: 'number',
        required: true,
        placeholder: '2025',
      },
      {
        key: 'program',
        label: 'Program / Branch',
        type: 'text',
        required: false,
        placeholder: 'B.Tech ECE',
      },
    ],
  },
  ENROLLMENT_CERTIFICATE: {
    defaultCategory: 'EDUCATION',
    identificationFields: [
      {
        key: 'enrollmentNumber',
        label: 'Enrollment Number',
        required: true,
        placeholder: 'ENR-2025-042',
      },
      {
        key: 'registrationNumber',
        label: 'Registration Number (Optional)',
        required: false,
        placeholder: 'REG-2025-042',
      },
    ],
    supportingFields: [
      {
        key: 'program',
        label: 'Academic Program',
        type: 'text',
        required: true,
        placeholder: 'B.Tech Computer Science',
      },
      {
        key: 'admissionYear',
        label: 'Admission Year',
        type: 'number',
        required: true,
        placeholder: '2023',
      },
    ],
  },
  IDENTITY_CARD: {
    defaultCategory: 'IDENTITY',
    identificationFields: [
      {
        key: 'documentReferenceNumber',
        label: 'Document Reference Number',
        required: true,
        placeholder: 'GOV-ID-2026-4410',
      },
      {
        key: 'aadhaarMaskedRef',
        label: 'Masked Aadhaar Ref (Last 4 digits only, Optional)',
        required: false,
        placeholder: 'XXXX-XXXX-4821',
      },
    ],
    supportingFields: [
      {
        key: 'issuingAuthority',
        label: 'Issuing Authority',
        type: 'text',
        required: true,
        placeholder: 'State Identity Authority',
      },
      {
        key: 'birthYear',
        label: 'Birth Year',
        type: 'number',
        required: false,
        placeholder: '2001',
      },
      {
        key: 'nationality',
        label: 'Nationality',
        type: 'text',
        required: false,
        placeholder: 'Indian',
      },
    ],
  },
  AGE_VERIFICATION: {
    defaultCategory: 'IDENTITY',
    identificationFields: [
      {
        key: 'documentReferenceNumber',
        label: 'Document Reference / Certificate Number',
        required: true,
        placeholder: 'BIRTH-REG-2001-118',
      },
    ],
    supportingFields: [
      {
        key: 'issuingAuthority',
        label: 'Issuing Authority',
        type: 'text',
        required: true,
        placeholder: 'Municipal Civil Registry',
      },
      {
        key: 'birthYear',
        label: 'Birth Year',
        type: 'number',
        required: true,
        placeholder: '2001',
      },
      {
        key: 'country',
        label: 'Country',
        type: 'text',
        required: false,
        placeholder: 'India',
      },
    ],
  },
  EMPLOYMENT_PROOF: {
    defaultCategory: 'EMPLOYMENT',
    identificationFields: [
      {
        key: 'employeeId',
        label: 'Employee ID',
        required: true,
        placeholder: 'EMP-9042',
      },
      {
        key: 'documentReferenceNumber',
        label: 'HR Offer / Reference Number (Optional)',
        required: false,
        placeholder: 'HR-2025-9042',
      },
    ],
    supportingFields: [
      {
        key: 'employerName',
        label: 'Employer / Organization Name',
        type: 'text',
        required: true,
        placeholder: 'Acme Corp',
      },
      {
        key: 'roleTitle',
        label: 'Role / Designation',
        type: 'text',
        required: true,
        placeholder: 'Senior Software Engineer',
      },
      {
        key: 'startYear',
        label: 'Start Year',
        type: 'number',
        required: true,
        placeholder: '2024',
      },
    ],
  },
  RESIDENCY_PROOF: {
    defaultCategory: 'OTHER',
    identificationFields: [
      {
        key: 'documentReferenceNumber',
        label: 'Document / Consumer Reference Number',
        required: true,
        placeholder: 'RES-BLR-88210',
      },
    ],
    supportingFields: [
      {
        key: 'issuingAuthority',
        label: 'Issuing Municipality / Authority',
        type: 'text',
        required: true,
        placeholder: 'Bengaluru Civic Office',
      },
      {
        key: 'city',
        label: 'City',
        type: 'text',
        required: true,
        placeholder: 'Bengaluru',
      },
      {
        key: 'state',
        label: 'State / Region',
        type: 'text',
        required: false,
        placeholder: 'Karnataka',
      },
      {
        key: 'postalCode',
        label: 'Postal Code',
        type: 'text',
        required: false,
        placeholder: '560001',
      },
    ],
  },
});
