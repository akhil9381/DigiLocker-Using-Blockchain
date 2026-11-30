'use strict';

const { z } = require('zod');
const { ZKP_CIRCUITS, ZKP_VERDICTS } = require('../models/VerificationLog');

const optionalEmptyToUndefined = (schema) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    schema.optional()
  );

const verifyProofSchema = z.object({
  body: z.object({
    circuitName: z.enum(ZKP_CIRCUITS),
    proof: z.object({
      pi_a: z.array(z.string().min(1)).min(2),
      pi_b: z.array(z.array(z.string().min(1)).min(2)).min(2),
      pi_c: z.array(z.string().min(1)).min(2),
      protocol: z.string().optional(),
      curve: z.string().optional(),
    }),
    publicSignals: z.array(z.union([z.string(), z.number()])).min(3).max(8),
    verifyOnChain: z.boolean().optional().default(false),
  }),
});

const listVerificationsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    circuitName: optionalEmptyToUndefined(z.enum(ZKP_CIRCUITS)),
    verdict: optionalEmptyToUndefined(z.enum(ZKP_VERDICTS)),
  }),
});

const verificationIdParamSchema = z.object({
  params: z.object({
    id: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid verification ID'),
  }),
});

module.exports = {
  verifyProofSchema,
  listVerificationsSchema,
  verificationIdParamSchema,
};
