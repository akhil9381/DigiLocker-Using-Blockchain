'use strict';

const { z } = require('zod');
const { ROLES, ISSUER_APPROVAL_STATUS } = require('../models/User');
const { CREDENTIAL_STATUS, CREDENTIAL_TYPES } = require('../models/Credential');

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

const optionalEmptyToUndefined = (schema) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    schema.optional()
  );

const listAdminUsersSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    role: optionalEmptyToUndefined(z.enum(Object.values(ROLES))),
    search: optionalEmptyToUndefined(z.string().trim().min(1).max(100)),
    isActive: optionalEmptyToUndefined(z.enum(['true', 'false'])),
    issuerApprovalStatus: optionalEmptyToUndefined(z.enum(Object.values(ISSUER_APPROVAL_STATUS))),
  }),
});

const updateUserStatusSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid user ID'),
  }),
  body: z.object({
    isActive: z.boolean(),
  }),
});

const updateIssuerApprovalSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid issuer ID'),
  }),
  body: z.object({
    status: z.enum([ISSUER_APPROVAL_STATUS.APPROVED, ISSUER_APPROVAL_STATUS.REJECTED]),
    note: optionalEmptyToUndefined(z.string().trim().min(2).max(300)),
  }),
});

const listAdminCredentialsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: optionalEmptyToUndefined(z.enum(Object.values(CREDENTIAL_STATUS))),
    credentialType: optionalEmptyToUndefined(z.enum(CREDENTIAL_TYPES)),
    search: optionalEmptyToUndefined(z.string().trim().min(1).max(100)),
  }),
});

const listAdminLogsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  }),
});

module.exports = {
  listAdminUsersSchema,
  updateUserStatusSchema,
  updateIssuerApprovalSchema,
  listAdminCredentialsSchema,
  listAdminLogsSchema,
};
