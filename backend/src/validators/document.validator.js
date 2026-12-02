'use strict';

const { z } = require('zod');
const { DOCUMENT_CATEGORIES, DOCUMENT_SOURCES } = require('../models/Document');

const SORT_OPTIONS = ['newest', 'oldest', 'title_asc', 'title_desc', 'size_desc', 'size_asc'];

const optionalEmptyToUndefined = (schema) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    schema.optional()
  );

const uploadDocumentSchema = z.object({
  body: z.object({
    title: z
      .string()
      .trim()
      .min(2, 'Document title must be at least 2 characters')
      .max(150, 'Document title must be at most 150 characters'),
    category: z.preprocess(
      (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
      z.enum(DOCUMENT_CATEGORIES).default('OTHER')
    ),
    description: z.preprocess(
      (val) => (typeof val === 'string' ? val.trim() : ''),
      z.string().max(500, 'Description must be at most 500 characters').default('')
    ),
  }),
});

const listDocumentsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    category: optionalEmptyToUndefined(z.enum(DOCUMENT_CATEGORIES)),
    source: optionalEmptyToUndefined(z.enum(Object.values(DOCUMENT_SOURCES))),
    search: optionalEmptyToUndefined(z.string().trim().min(1).max(100)),
    includeArchived: optionalEmptyToUndefined(z.enum(['true', 'false'])),
    sortBy: optionalEmptyToUndefined(z.enum(SORT_OPTIONS)).default('newest'),
  }),
});

const documentIdParamSchema = z.object({
  params: z.object({
    id: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid document ID'),
  }),
});

const anchorDocumentSchema = z.object({
  params: z.object({
    id: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid document ID'),
  }),
  body: z.object({
    txHash: z
      .string()
      .trim()
      .regex(/^0x[a-fA-F0-9]{64}$/, 'Must be a valid 32-byte transaction hash'),
  }),
});

module.exports = {
  SORT_OPTIONS,
  uploadDocumentSchema,
  listDocumentsSchema,
  documentIdParamSchema,
  anchorDocumentSchema,
};
