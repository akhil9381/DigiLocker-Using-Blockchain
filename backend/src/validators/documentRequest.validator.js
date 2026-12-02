'use strict';

const { z } = require('zod');
const { DOCUMENT_CATEGORIES } = require('../models/Document');
const { CREDENTIAL_TYPES } = require('../models/Credential');
const { INSTITUTION_TYPES } = require('../models/User');
const { DOCUMENT_REQUEST_STATUS } = require('../models/DocumentRequest');

const objectIdString = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid ObjectId');
const bytes32Hex = z
  .string()
  .trim()
  .regex(/^0x[a-fA-F0-9]{64}$/, 'Must be a valid 32-byte hex string');

const optionalEmptyToUndefined = (schema) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    schema.optional()
  );

const rawAadhaarRegex = /^\d{4}[\s-]?\d{4}[\s-]?\d{4}$/;

const safeDetailValue = z.union([z.string().trim().max(200), z.number(), z.boolean()]);

function assertNoRawAadhaar(record, ctx, pathPrefix) {
  if (!record || typeof record !== 'object') return;
  for (const [key, value] of Object.entries(record)) {
    const strVal = String(value ?? '').trim();
    if (
      rawAadhaarRegex.test(strVal) ||
      (/aadhaar|aadhar/i.test(key) && /\d{12}/.test(strVal.replace(/[\s-]/g, '')))
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [pathPrefix, key],
        message:
          'Do not submit full 12-digit Aadhaar numbers; provide an institutional ID or masked reference.',
      });
    }
  }
}

const REQUIRED_FIELDS_BY_TYPE = {
  DEGREE_CERTIFICATE: {
    idAnyOf: ['rollNumber', 'registrationNumber', 'studentId'],
    idHint: 'Provide Roll Number, Registration Number, or Student ID',
    supportingAll: ['universityName', 'degree', 'graduationYear'],
  },
  MARKSHEET: {
    idAll: ['rollNumber', 'registrationNumber'],
    supportingAll: ['universityName', 'semester', 'examinationYear'],
  },
  ENROLLMENT_CERTIFICATE: {
    idAnyOf: ['enrollmentNumber', 'registrationNumber', 'studentId'],
    idHint: 'Provide Enrollment Number, Registration Number, or Student ID',
    supportingAll: ['program'],
  },
  IDENTITY_CARD: {
    idAnyOf: ['documentReferenceNumber', 'studentId', 'rollNumber'],
    idHint: 'Provide Document Reference Number or Student ID',
    supportingAll: ['issuingAuthority'],
  },
  AGE_VERIFICATION: {
    idAnyOf: ['documentReferenceNumber', 'studentId', 'registrationNumber'],
    idHint: 'Provide Document Reference Number or Registration Number',
    supportingAll: ['issuingAuthority'],
  },
  EMPLOYMENT_PROOF: {
    idAnyOf: ['employeeId', 'documentReferenceNumber'],
    idHint: 'Provide Employee ID or Document Reference Number',
    supportingAll: ['employerName'],
  },
  RESIDENCY_PROOF: {
    idAnyOf: ['documentReferenceNumber', 'utilityAccountNumber'],
    idHint: 'Provide Document Reference Number',
    supportingAll: ['issuingAuthority'],
  },
};

function hasNonEmpty(record, key) {
  const val = record?.[key];
  return val !== undefined && val !== null && String(val).trim() !== '';
}

const listIssuersSchema = z.object({
  query: z.object({
    search: optionalEmptyToUndefined(z.string().trim().min(1).max(120)),
    documentType: optionalEmptyToUndefined(z.enum(CREDENTIAL_TYPES)),
    institutionType: optionalEmptyToUndefined(z.enum(INSTITUTION_TYPES)),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
});

const createDocumentRequestSchema = z.object({
  body: z
    .object({
      issuerId: objectIdString,
      documentCategory: z.enum(DOCUMENT_CATEGORIES),
      documentType: z.enum(CREDENTIAL_TYPES),
      identificationDetails: z
        .record(z.string().trim().min(1).max(60), safeDetailValue)
        .refine((obj) => Object.values(obj).some((v) => String(v ?? '').trim() !== ''), {
          message: 'Provide at least one identification detail',
        }),
      supportingInformation: z
        .record(z.string().trim().min(1).max(60), safeDetailValue)
        .default({}),
      description: z.preprocess(
        (val) => (typeof val === 'string' ? val.trim() : ''),
        z.string().max(500).default('')
      ),
    })
    .superRefine((data, ctx) => {
      assertNoRawAadhaar(data.identificationDetails, ctx, 'identificationDetails');
      assertNoRawAadhaar(data.supportingInformation, ctx, 'supportingInformation');

      const rules = REQUIRED_FIELDS_BY_TYPE[data.documentType];
      if (!rules) return;

      if (rules.idAll) {
        for (const key of rules.idAll) {
          if (!hasNonEmpty(data.identificationDetails, key)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['identificationDetails', key],
              message: `${key} is required for ${data.documentType}`,
            });
          }
        }
      }

      if (rules.idAnyOf) {
        const anyPresent = rules.idAnyOf.some((k) => hasNonEmpty(data.identificationDetails, k));
        if (!anyPresent) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['identificationDetails'],
            message: rules.idHint,
          });
        }
      }

      if (rules.supportingAll) {
        for (const key of rules.supportingAll) {
          if (!hasNonEmpty(data.supportingInformation, key)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['supportingInformation', key],
              message: `${key} is required for ${data.documentType}`,
            });
          }
        }
      }
    }),
});

const listDocumentRequestsSchema = z.object({
  query: z.object({
    status: optionalEmptyToUndefined(z.enum(Object.values(DOCUMENT_REQUEST_STATUS))),
    documentType: optionalEmptyToUndefined(z.enum(CREDENTIAL_TYPES)),
    documentCategory: optionalEmptyToUndefined(z.enum(DOCUMENT_CATEGORIES)),
    search: optionalEmptyToUndefined(z.string().trim().min(1).max(120)),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
});

const requestIdParamSchema = z.object({
  params: z.object({
    id: objectIdString,
  }),
});

const cancelDocumentRequestSchema = z.object({
  params: z.object({
    id: objectIdString,
  }),
  body: z.object({
    reason: optionalEmptyToUndefined(z.string().trim().max(500)),
  }),
});

const respondDocumentRequestSchema = z.object({
  params: z.object({
    id: objectIdString,
  }),
  body: z
    .object({
      identificationDetails: z
        .record(z.string().trim().min(1).max(60), safeDetailValue)
        .optional(),
      supportingInformation: z
        .record(z.string().trim().min(1).max(60), safeDetailValue)
        .optional(),
      description: optionalEmptyToUndefined(z.string().trim().max(500)),
      holderResponseNote: z
        .string()
        .trim()
        .min(3, 'Provide a brief note describing your updated information')
        .max(1000),
    })
    .superRefine((data, ctx) => {
      assertNoRawAadhaar(data.identificationDetails, ctx, 'identificationDetails');
      assertNoRawAadhaar(data.supportingInformation, ctx, 'supportingInformation');
    }),
});

const assignDocumentRequestSchema = z.object({
  params: z.object({
    id: objectIdString,
  }),
  body: z.object({
    name: z.string().trim().min(2, 'Officer name is required').max(100),
    email: z.string().trim().email('Valid officer email is required').toLowerCase(),
    roleTitle: optionalEmptyToUndefined(z.string().trim().min(2).max(100)),
  }),
});

const reviewDocumentRequestSchema = z.object({
  params: z.object({
    id: objectIdString,
  }),
  body: z
    .object({
      status: z.enum([
        DOCUMENT_REQUEST_STATUS.UNDER_REVIEW,
        DOCUMENT_REQUEST_STATUS.ADDITIONAL_INFO_REQUIRED,
        DOCUMENT_REQUEST_STATUS.APPROVED,
        DOCUMENT_REQUEST_STATUS.REJECTED,
      ]),
      issuerRemarks: optionalEmptyToUndefined(z.string().trim().max(1000)),
      additionalInfoRequested: optionalEmptyToUndefined(z.string().trim().max(1000)),
      recordsChecked: z.boolean().optional(),
      identityConfirmed: z.boolean().optional(),
      verifiedBy: optionalEmptyToUndefined(z.string().trim().min(2).max(150)),
      verificationNotes: optionalEmptyToUndefined(z.string().trim().max(500)),
    })
    .superRefine((data, ctx) => {
      if (data.status === DOCUMENT_REQUEST_STATUS.ADDITIONAL_INFO_REQUIRED) {
        const msg = data.additionalInfoRequested || data.issuerRemarks || '';
        if (msg.trim().length < 5) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['additionalInfoRequested'],
            message: 'Specify what additional information is needed (at least 5 characters)',
          });
        }
      }
      if (data.status === DOCUMENT_REQUEST_STATUS.REJECTED) {
        if (!data.issuerRemarks || data.issuerRemarks.trim().length < 5) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['issuerRemarks'],
            message: 'Provide a clear rejection reason in issuerRemarks (at least 5 characters)',
          });
        }
      }
      if (data.status === DOCUMENT_REQUEST_STATUS.APPROVED) {
        if (data.recordsChecked !== true || data.identityConfirmed !== true) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['recordsChecked'],
            message:
              'Manual verification checklist (recordsChecked and identityConfirmed) must both be confirmed before approval',
          });
        }
      }
    }),
});

const parseAttributesPreprocess = z.preprocess((val) => {
  if (typeof val === 'string') {
    try {
      return JSON.parse(val);
    } catch {
      return val;
    }
  }
  return val;
}, z.record(z.string().trim().min(1), z.union([z.string(), z.number(), z.boolean()])).refine((obj) => Object.keys(obj).length > 0, {
  message: 'At least one credential attribute is required',
}));

const prepareRequestIssuanceSchema = z.object({
  params: z.object({
    id: objectIdString,
  }),
  body: z.object({
    title: z.string().trim().min(2).max(150),
    attributes: parseAttributesPreprocess,
    expiresAt: optionalEmptyToUndefined(z.string().min(4)),
  }),
});

const finalizeRequestIssuanceSchema = z.object({
  params: z.object({
    id: objectIdString,
  }),
  body: z.object({
    title: z.string().trim().min(2).max(150),
    attributes: parseAttributesPreprocess,
    salt: z.string().trim().min(1),
    commitment: bytes32Hex,
    subjectHash: bytes32Hex,
    schemaHash: bytes32Hex,
    txHash: bytes32Hex,
    issuerSignature: z.string().trim().min(10, 'Issuer EIP-191 digital signature is required'),
    expiresAt: optionalEmptyToUndefined(z.string().min(4)),
  }),
});

module.exports = {
  listIssuersSchema,
  createDocumentRequestSchema,
  listDocumentRequestsSchema,
  requestIdParamSchema,
  cancelDocumentRequestSchema,
  respondDocumentRequestSchema,
  assignDocumentRequestSchema,
  reviewDocumentRequestSchema,
  prepareRequestIssuanceSchema,
  finalizeRequestIssuanceSchema,
};
