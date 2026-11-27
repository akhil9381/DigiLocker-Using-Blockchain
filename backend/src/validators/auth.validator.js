'use strict';

const { z } = require('zod');
const { SELF_REGISTER_ROLES, ROLES } = require('../models/User');

const optionalTrimmedString = (minLen, maxLen) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    z.string().trim().min(minLen).max(maxLen).optional()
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
      password: z
        .string()
        .min(8, 'Password must be at least 8 characters')
        .max(128, 'Password must be at most 128 characters')
        .regex(
          /^(?=.*[A-Za-z])(?=.*\d).+$/,
          'Password must contain at least one letter and one number'
        ),
      role: z.enum(SELF_REGISTER_ROLES).default(ROLES.USER),
      institutionName: optionalTrimmedString(2, 150),
      institutionRegistrationId: optionalTrimmedString(2, 100),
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

module.exports = {
  registerSchema,
  loginSchema,
  linkWalletSchema,
};
