'use strict';

const { z } = require('zod');
const { SELF_REGISTER_ROLES, ROLES, INSTITUTION_TYPES } = require('../models/User');
const { CREDENTIAL_TYPES } = require('../models/Credential');

const optionalTrimmedString = (minLen, maxLen) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    z.string().trim().min(minLen).max(maxLen).optional()
  );

const passwordRule = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(
    /^(?=.*[A-Za-z])(?=.*\d).+$/,
    'Password must contain at least one letter and one number'
  );

const registerSchema = z.object({
  body: z
    .object({
      fullName: z
        .string()
        .trim()
        .min(2, 'Full name must be at least 2 characters')
        .max(100, 'Full name must be at most 100 characters'),
      email: z.string().trim().email('Valid email address is required').toLowerCase(),
      password: passwordRule,
      role: z.enum(SELF_REGISTER_ROLES).default(ROLES.USER),
      institutionName: optionalTrimmedString(2, 150),
      institutionRegistrationId: optionalTrimmedString(2, 100),
      institutionType: optionalTrimmedString(2, 40).pipe(z.enum(INSTITUTION_TYPES).optional()),
      authorizedDocumentTypes: z.array(z.enum(CREDENTIAL_TYPES)).max(20).optional(),
      organizationName: optionalTrimmedString(2, 150),
    })
    .superRefine((data, ctx) => {
      if (data.role === ROLES.ISSUER && !data.institutionName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['institutionName'],
          message: 'Institution name is required when registering as an ISSUER',
        });
      }
    }),
});

const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().email('Valid email address is required').toLowerCase(),
    password: z.string().min(1, 'Password is required'),
  }),
});

const linkWalletSchema = z.object({
  body: z.object({
    walletAddress: z
      .string()
      .trim()
      .regex(/^0x[a-fA-F0-9]{40}$/, 'Invalid Ethereum wallet address'),
    signature: z.string().trim().min(1, 'Wallet signature is required'),
  }),
});

const updateProfileSchema = z.object({
  body: z
    .object({
      fullName: optionalTrimmedString(2, 100),
      phone: z.preprocess(
        (val) => (typeof val === 'string' && val.trim() === '' ? '' : val),
        z.string().trim().max(30).optional()
      ),
      bio: z.preprocess(
        (val) => (typeof val === 'string' && val.trim() === '' ? '' : val),
        z.string().trim().max(400).optional()
      ),
      institutionName: optionalTrimmedString(2, 150),
      institutionRegistrationId: z.preprocess(
        (val) => (typeof val === 'string' && val.trim() === '' ? '' : val),
        z.string().trim().max(100).optional()
      ),
      institutionType: optionalTrimmedString(2, 40).pipe(z.enum(INSTITUTION_TYPES).optional()),
      authorizedDocumentTypes: z.array(z.enum(CREDENTIAL_TYPES)).max(20).optional(),
      authorizedPersonnel: z
        .array(
          z.object({
            name: z.string().trim().min(2).max(100),
            email: z.string().trim().email().toLowerCase(),
            roleTitle: optionalTrimmedString(2, 100),
            active: z.boolean().optional().default(true),
          })
        )
        .max(50)
        .optional(),
      organizationName: z.preprocess(
        (val) => (typeof val === 'string' && val.trim() === '' ? '' : val),
        z.string().trim().max(150).optional()
      ),
    })
    .refine((data) => Object.values(data).some((v) => v !== undefined), {
      message: 'Provide at least one profile field to update',
    }),
});

const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: passwordRule,
  }),
});

module.exports = {
  registerSchema,
  loginSchema,
  linkWalletSchema,
  updateProfileSchema,
  changePasswordSchema,
};
