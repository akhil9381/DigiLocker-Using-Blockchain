'use strict';

const { z } = require('zod');

const optionalFilterString = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
  z.string().trim().min(1).max(100).optional()
);

const listAuditLogsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    action: optionalFilterString,
    resourceType: optionalFilterString,
    status: z.preprocess(
      (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
      z.enum(['SUCCESS', 'FAILURE']).optional()
    ),
  }),
});

module.exports = {
  listAuditLogsSchema,
};
