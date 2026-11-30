'use strict';

const { z } = require('zod');
const { REQUEST_TYPES, REQUEST_STATUS } = require('../models/VerificationRequest');

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

const optionalEmptyToUndefined = (schema) =>
  z.preprocess(
    (val) => (val === null || val === undefined || (typeof val === 'string' && val.trim() === '') ? undefined : val),
    schema.optional()
  );

const createRequestSchema = z.object({
  body: z.object({
    userEmail: z.string().trim().email('Valid user email is required').toLowerCase(),
    requestedType: z.enum(REQUEST_TYPES),
    credentialType: optionalEmptyToUndefined(z.string().trim().min(2).max(80)),
    requestedAttributes: z.array(z.string().trim().min(1)).optional().default([]),
    zkpParameters: z
      .object({
        minAge: z.coerce.number().int().min(1).max(150).optional(),
        minGraduationYear: z.coerce.number().int().min(1950).max(2100).optional(),
        minCgpa: z.coerce.number().min(0).max(10).optional(),
      })
      .optional()
      .default({}),
    purpose: z.string().trim().min(3, 'Verification purpose is required').max(300),
    expiresInHours: z.coerce.number().min(1).max(720).optional().default(72),
  }),
});

const listRequestsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    status: optionalEmptyToUndefined(z.enum(Object.values(REQUEST_STATUS))),
    requestedType: optionalEmptyToUndefined(z.enum(REQUEST_TYPES)),
  }),
});

const requestIdParamSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid verification request ID'),
  }),
});

const approveRequestSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid verification request ID'),
  }),
  body: z.object({
    documentId: optionalEmptyToUndefined(z.string().regex(objectIdRegex, 'Invalid documentId')),
    credentialId: optionalEmptyToUndefined(z.string().regex(objectIdRegex, 'Invalid credentialId')),
    allowedAttributes: z.array(z.string().trim().min(1)).optional(),
    expiresInHours: optionalEmptyToUndefined(z.coerce.number().min(1).max(720)),
    maxAccessCount: optionalEmptyToUndefined(z.coerce.number().int().min(1).max(100)),
    circuitName: optionalEmptyToUndefined(z.string().trim().min(2)),
    proof: z
      .object({
        pi_a: z.array(z.string().min(1)).min(2),
        pi_b: z.array(z.array(z.string().min(1)).min(2)).min(2),
        pi_c: z.array(z.string().min(1)).min(2),
        protocol: z.string().optional(),
        curve: z.string().optional(),
      })
      .optional(),
    publicSignals: z.array(z.union([z.string(), z.number()])).min(3).max(8).optional(),
    verifyOnChain: z.boolean().optional().default(true),
  }),
});

const rejectRequestSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid verification request ID'),
  }),
  body: z.object({
    reason: optionalEmptyToUndefined(z.string().trim().min(2).max(300)),
  }),
});

module.exports = {
  createRequestSchema,
  listRequestsSchema,
  requestIdParamSchema,
  approveRequestSchema,
  rejectRequestSchema,
};
