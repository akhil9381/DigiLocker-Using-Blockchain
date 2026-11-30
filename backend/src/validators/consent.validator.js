'use strict';

const { z } = require('zod');
const { CONSENT_RESOURCE_TYPES, CONSENT_STATUS } = require('../models/ConsentShare');

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

const optionalEmptyToUndefined = (schema) =>
  z.preprocess(
    (val) => (val === null || val === undefined || (typeof val === 'string' && val.trim() === '') ? undefined : val),
    schema.optional()
  );

const createConsentSchema = z.object({
  body: z
    .object({
      verifierEmail: z.string().trim().email('Valid verifier email is required').toLowerCase(),
      resourceType: z.enum(Object.values(CONSENT_RESOURCE_TYPES)),
      documentId: optionalEmptyToUndefined(
        z.string().regex(objectIdRegex, 'Invalid documentId')
      ),
      credentialId: optionalEmptyToUndefined(
        z.string().regex(objectIdRegex, 'Invalid credentialId')
      ),
      allowedAttributes: z.array(z.string().trim().min(1)).optional().default([]),
      purpose: z
        .string()
        .trim()
        .min(2, 'Sharing purpose must be at least 2 characters')
        .max(300, 'Sharing purpose must be at most 300 characters'),
      expiresInHours: optionalEmptyToUndefined(z.coerce.number().min(1).max(720)),
      expiresAt: optionalEmptyToUndefined(z.string().min(4)),
      maxAccessCount: optionalEmptyToUndefined(z.coerce.number().int().min(1).max(100)),
    })
    .superRefine((data, ctx) => {
      if (data.resourceType === CONSENT_RESOURCE_TYPES.DOCUMENT && !data.documentId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['documentId'],
          message: 'documentId is required when sharing a DOCUMENT',
        });
      }
      if (data.resourceType === CONSENT_RESOURCE_TYPES.CREDENTIAL && !data.credentialId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['credentialId'],
          message: 'credentialId is required when sharing a CREDENTIAL',
        });
      }
      if (data.allowedAttributes.some((attr) => attr.toLowerCase() === 'salt')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['allowedAttributes'],
          message: 'Private blinding salt cannot be disclosed via consent sharing',
        });
      }
    }),
});

const listConsentsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    status: optionalEmptyToUndefined(z.enum(Object.values(CONSENT_STATUS))),
    resourceType: optionalEmptyToUndefined(z.enum(Object.values(CONSENT_RESOURCE_TYPES))),
  }),
});

const consentIdParamSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid consent ID'),
  }),
});

module.exports = {
  createConsentSchema,
  listConsentsSchema,
  consentIdParamSchema,
};
