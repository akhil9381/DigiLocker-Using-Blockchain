import { describe, expect, it } from 'vitest';
import {
  CREDENTIAL_TYPES,
  DOCUMENT_CATEGORIES,
  ROLE_HOME_ROUTES,
  ROLES,
  SELF_REGISTER_ROLES,
} from '../utils/constants';
import { formatDateTime, formatFileSize, truncateAddress, truncateCid } from '../utils/formatters';
import { validateEmail, validatePassword } from '../utils/validators';

describe('frontend utilities and role constants', () => {
  it('truncates Ethereum addresses cleanly and handles empty input', () => {
    expect(truncateAddress('0x1234567890abcdef1234567890abcdef12345678')).toBe('0x1234...5678');
    expect(truncateAddress(null)).toBe('Not linked');
    expect(truncateAddress('')).toBe('Not linked');
  });

  it('formats valid ISO dates and guards invalid dates', () => {
    expect(formatDateTime(null)).toBe('—');
    expect(formatDateTime('not-a-date')).toBe('—');
    expect(formatDateTime('2026-11-27T10:30:00.000Z')).not.toBe('—');
  });

  it('validates emails and password strength rules', () => {
    expect(validateEmail('alice@example.com')).toBeNull();
    expect(validateEmail('bad-email')).toBeTruthy();

    expect(validatePassword('Password123')).toBeNull();
    expect(validatePassword('short1')).toBeTruthy();
    expect(validatePassword('onlyletters')).toBeTruthy();
  });

  it('defines home routes for all roles and excludes ADMIN from self-registration', () => {
    for (const role of Object.values(ROLES)) {
      expect(ROLE_HOME_ROUTES[role]).toBeTruthy();
    }
    const selfValues = SELF_REGISTER_ROLES.map((r) => r.value);
    expect(selfValues).toEqual([ROLES.USER, ROLES.ISSUER, ROLES.VERIFIER]);
    expect(selfValues).not.toContain(ROLES.ADMIN);
  });

  it('formats file sizes and truncates IPFS CIDs cleanly', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2.0 KB');
    expect(formatFileSize(3 * 1024 * 1024)).toBe('3.00 MB');
    expect(formatFileSize(-1)).toBe('—');

    expect(truncateCid('bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi')).toBe(
      'bafybeigdy...5fbzdi'
    );
    expect(truncateCid('')).toBe('—');
  });

  it('includes employment documents, marksheet/enrollment credentials, and admin console route', () => {
    expect(ROLE_HOME_ROUTES.ADMIN).toBe('/admin/dashboard');
    expect(DOCUMENT_CATEGORIES).toContain('EMPLOYMENT');
    const credTypeValues = CREDENTIAL_TYPES.map((t) => t.value);
    expect(credTypeValues).toContain('MARKSHEET');
    expect(credTypeValues).toContain('ENROLLMENT_CERTIFICATE');
  });
});
