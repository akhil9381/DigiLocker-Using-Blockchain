'use strict';

const { z } = require('zod');
const { CREDENTIAL_TYPES, CREDENTIAL_STATUS } = require('../models/Credential');

const bytes32Hex = z
  .string()
  .trim()
  .regex(/^0x[a-fA-F0-9]{64}$/, 'Must be a valid 32-byte hex string');

const objectIdString = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid ObjectId');

const optionalEmptyToUndefined = (schema) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    schema.optional()
  );

const attributesSchema = z
  .record(z.string().trim().min(1), z.union([z.string(), z.number(), z.boolean()]))
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one credential attribute is required',
  });

const prepareItemSchema = z.object({
  subjectEmail: z.string().trim().email('Valid holder email is required').toLowerCase(),
  credentialType: z.enum(CREDENTIAL_TYPES),
  title: z.string().trim().min(2).max(150),
  attributes: attributesSchema,
  expiresAt: optionalEmptyToUndefined(z.string().datetime({ offset: true }).or(z.string().min(4))),
  linkedDocumentId: optionalEmptyToUndefined(objectIdString),
});

const prepareCredentialSchema = z.object({
  body: prepareItemSchema,
});

const prepareBulkCredentialsSchema = z.object({
  body: z.object({
    items: z.array(prepareItemSchema).min(1, 'At least one item is required').max(50),
  }),
});

const issueItemPayloadSchema = z.object({
  subjectEmail: z.string().trim().email().toLowerCase(),
  credentialType: z.enum(CREDENTIAL_TYPES),
  title: z.string().trim().min(2).max(150),
  attributes: attributesSchema,
  salt: z.string().trim().min(1),
  commitment: bytes32Hex,
  subjectHash: bytes32Hex,
  schemaHash: bytes32Hex,
  expiresAt: optionalEmptyToUndefined(z.string()),
  linkedDocumentId: optionalEmptyToUndefined(objectIdString),
  issuerSignature: optionalEmptyToUndefined(z.string().trim().min(10)),
});

const issueCredentialSchema = z.object({
  body: issueItemPayloadSchema.extend({
    txHash: bytes32Hex,
  }),
});

const issueBulkCredentialsSchema = z.object({
  body: z.object({
    txHash: bytes32Hex,
    items: z.array(issueItemPayloadSchema).min(1).max(50),
  }),
});

const revokeCredentialSchema = z.object({
  params: z.object({
    id: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid credential ID'),
  }),
  body: z.object({
    txHash: bytes32Hex,
    reason: z.string().trim().min(2, 'Revocation reason is required').max(300),
  }),
});

const credentialIdParamSchema = z.object({
  params: z.object({
    id: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid credential ID'),
  }),
});

const commitmentParamSchema = z.object({
  params: z.object({
    commitment: bytes32Hex,
  }),
});

const verificationRefParamSchema = z.object({
  params: z.object({
    ref: z
      .string()
      .trim()
      .regex(/^[a-fA-F0-9]{16,64}$/, 'Invalid QR verification reference'),
  }),
});

const listCredentialsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    status: optionalEmptyToUndefined(z.enum(Object.values(CREDENTIAL_STATUS))),
    credentialType: optionalEmptyToUndefined(z.enum(CREDENTIAL_TYPES)),
  }),
});

const searchStudentsSchema = z.object({
  query: z.object({
    search: optionalEmptyToUndefined(z.string().trim().min(1).max(100)),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
});

module.exports = {
  prepareCredentialSchema,
  prepareBulkCredentialsSchema,
  issueCredentialSchema,
  issueBulkCredentialsSchema,
  revokeCredentialSchema,
  credentialIdParamSchema,
  commitmentParamSchema,
  verificationRefParamSchema,
  listCredentialsSchema,
  searchStudentsSchema,
};
