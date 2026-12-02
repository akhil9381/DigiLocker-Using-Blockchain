'use strict';

const { generateOfficialCertificatePdf, escapePdfString } = require('../../src/utils/certificatePdf');

describe('certificatePdf generator unit tests', () => {
  it('escapes parentheses and backslashes cleanly for PDF text operators', () => {
    expect(escapePdfString('B.Tech (CS) \\ Honours')).toBe('B.Tech \\(CS\\) \\\\ Honours');
  });

  it('produces a valid PDF 1.4 buffer with xref table, EOF marker, and embedded metadata', () => {
    const pdfBuffer = generateOfficialCertificatePdf({
      requestId: 'DOCREQ-2026-AB12CD34',
      title: 'B.Tech Computer Science Degree (Honours)',
      credentialType: 'DEGREE_CERTIFICATE',
      issuerName: 'National Institute of Technology',
      issuerWallet: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8',
      holderName: 'Alice Citizen',
      holderEmail: 'alice@example.com',
      attributes: {
        degree: 'B.Tech Computer Science',
        graduationYear: 2025,
        cgpa: 9.15,
      },
      commitment: '0x1111111111111111111111111111111111111111111111111111111111111111',
      issuanceTxHash: '0x2222222222222222222222222222222222222222222222222222222222222222',
      issuerSignature: '0xabcdef',
      issuedAt: '2026-11-30T10:00:00.000Z',
    });

    expect(Buffer.isBuffer(pdfBuffer)).toBe(true);
    expect(pdfBuffer.length).toBeGreaterThan(500);

    const text = pdfBuffer.toString('latin1');
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text).toContain('xref\n0 7\n');
    expect(text).toContain('trailer\n<< /Size 7 /Root 1 0 R >>');
    expect(text.trim().endsWith('%%EOF')).toBe(true);
    expect(text).toContain('DOCREQ-2026-AB12CD34');
    expect(text).toContain('National Institute of Technology');
    expect(text).toContain('B.Tech Computer Science Degree \\(Honours\\)');
  });
});
