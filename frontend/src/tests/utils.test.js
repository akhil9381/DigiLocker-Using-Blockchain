import { describe, expect, it } from 'vitest';
import {
  CREDENTIAL_TYPES,
  DOCUMENT_CATEGORIES,
  DOCUMENT_REQUEST_STATUS_LABELS,
  DOCUMENT_REQUEST_STATUS_LIST,
  DOCUMENT_REQUEST_TEMPLATES,
  DOCUMENT_SOURCE_LABELS,
  DOCUMENT_SOURCES,
  INSTITUTION_TYPES,
  ROLE_HOME_ROUTES,
  ROLES,
  SELF_REGISTER_ROLES,
} from '../utils/constants';
import { formatDateTime, formatFileSize, truncateAddress, truncateCid } from '../utils/formatters';
import { validateEmail, validatePassword } from '../utils/validators';
import { translateWalletError } from '../services/contract.service';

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

  it('translates stale Hardhat/MetaMask nonce, rejection, and revert errors cleanly', () => {
    const nonceErr = Object.assign(
      new Error(
        'could not coalesce error (error={ "code": -32603, "message": "RPC 0x7a69 Custom eth_sendRawTransaction: Nonce too high. Expected nonce to be 0 but got 1. Note that transactions can\'t be queued when automining." }, code=UNKNOWN_ERROR)'
      ),
      {
        code: 'UNKNOWN_ERROR',
        error: {
          code: -32603,
          message:
            "RPC 0x7a69 Custom eth_sendRawTransaction: Nonce too high. Expected nonce to be 0 but got 1. Note that transactions can't be queued when automining.",
        },
      }
    );

    const translatedNonce = translateWalletError(nonceErr);
    expect(translatedNonce.message).toContain('chain expects nonce 0, MetaMask sent 1');
    expect(translatedNonce.message).toContain('Clear activity tab data');

    const rejected = translateWalletError({ code: 4001, message: 'User denied transaction' });
    expect(rejected.message).toBe('Transaction was rejected in MetaMask.');

    const reverted = translateWalletError({ code: 'CALL_EXCEPTION', reason: 'DocumentAlreadyAnchored' });
    expect(reverted.message).toContain('DocumentAlreadyAnchored');
  });

  it('defines dynamic document request templates, all 7 statuses, and document source labels', () => {
    expect(DOCUMENT_REQUEST_STATUS_LIST).toEqual([
      'PENDING',
      'UNDER_REVIEW',
      'ADDITIONAL_INFO_REQUIRED',
      'APPROVED',
      'REJECTED',
      'ISSUED',
      'CANCELLED',
    ]);
    for (const status of DOCUMENT_REQUEST_STATUS_LIST) {
      expect(DOCUMENT_REQUEST_STATUS_LABELS[status]).toBeTruthy();
    }
    expect(DOCUMENT_SOURCE_LABELS[DOCUMENT_SOURCES.HOLDER_UPLOADED]).toBe('Holder Uploaded');
    expect(DOCUMENT_SOURCE_LABELS[DOCUMENT_SOURCES.ISSUER_ISSUED]).toBe('Issuer Issued');
    expect(INSTITUTION_TYPES.some((t) => t.value === 'UNIVERSITY')).toBe(true);

    for (const cred of CREDENTIAL_TYPES) {
      const tpl = DOCUMENT_REQUEST_TEMPLATES[cred.value];
      expect(tpl).toBeTruthy();
      expect(tpl.identificationFields.length).toBeGreaterThan(0);
      expect(tpl.supportingFields.length).toBeGreaterThan(0);
    }
  });
});
