'use strict';

function toAsciiSafe(value) {
  return String(value ?? '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapePdfString(text) {
  return toAsciiSafe(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapKeyValue(label, value, maxLen = 78) {
  const full = `${label}: ${toAsciiSafe(value)}`;
  if (full.length <= maxLen) return [full];

  const chunks = [];
  const indent = '  ';
  let remaining = full;
  let first = true;
  while (remaining.length > 0) {
    const limit = first ? maxLen : maxLen - indent.length;
    chunks.push((first ? '' : indent) + remaining.slice(0, limit));
    remaining = remaining.slice(limit);
    first = false;
  }
  return chunks;
}

/**
 * Generates a compact, standards-compliant PDF 1.4 certificate for issuer-issued credentials
 * when no external PDF/image attachment is uploaded.
 */
function generateOfficialCertificatePdf({
  requestId,
  title,
  credentialType,
  issuerName,
  issuerWallet,
  holderName,
  holderEmail,
  attributes = {},
  commitment,
  issuanceTxHash,
  issuerSignature,
  issuedAt,
}) {
  const lines = [
    { text: 'DIGILOCKER ZKP - OFFICIAL ISSUED CREDENTIAL', font: 'F2', size: 14, gap: 24 },
    {
      text: 'Cryptographically Signed & Anchored on Ethereum CredentialRegistry',
      font: 'F1',
      size: 9,
      gap: 20,
    },
    { text: '--------------------------------------------------------------------------', font: 'F1', size: 10, gap: 16 },
    { text: `Document Title: ${toAsciiSafe(title)}`, font: 'F2', size: 11, gap: 16 },
    { text: `Credential Type: ${toAsciiSafe(credentialType)}`, font: 'F1', size: 10, gap: 14 },
    { text: `Request Reference: ${toAsciiSafe(requestId || 'DIRECT-ISSUANCE')}`, font: 'F1', size: 10, gap: 18 },
    { text: 'ISSUING INSTITUTION', font: 'F2', size: 10, gap: 14 },
    ...wrapKeyValue('Institution', issuerName).map((text) => ({ text, font: 'F1', size: 10, gap: 14 })),
    ...wrapKeyValue('Issuer Wallet', issuerWallet).map((text) => ({ text, font: 'F1', size: 9, gap: 18 })),
    { text: 'CREDENTIAL HOLDER', font: 'F2', size: 10, gap: 14 },
    ...wrapKeyValue('Holder Name', holderName).map((text) => ({ text, font: 'F1', size: 10, gap: 14 })),
    ...wrapKeyValue('Holder Email', holderEmail).map((text) => ({ text, font: 'F1', size: 10, gap: 18 })),
    { text: 'VERIFIED ATTRIBUTES', font: 'F2', size: 10, gap: 14 },
  ];

  for (const [key, val] of Object.entries(attributes || {})) {
    for (const chunk of wrapKeyValue(key, val)) {
      lines.push({ text: chunk, font: 'F1', size: 10, gap: 14 });
    }
  }

  lines.push({ text: '', font: 'F1', size: 8, gap: 8 });
  lines.push({ text: 'BLOCKCHAIN & CRYPTOGRAPHIC ATTESTATION', font: 'F2', size: 10, gap: 14 });

  const issuedIso = issuedAt ? new Date(issuedAt).toISOString() : new Date().toISOString();
  lines.push({ text: `Issued At (UTC): ${issuedIso}`, font: 'F1', size: 9, gap: 13 });
  for (const chunk of wrapKeyValue('Commitment', commitment || 'N/A', 84)) {
    lines.push({ text: chunk, font: 'F1', size: 8.5, gap: 12 });
  }
  for (const chunk of wrapKeyValue('Ethereum TxHash', issuanceTxHash || 'N/A', 84)) {
    lines.push({ text: chunk, font: 'F1', size: 8.5, gap: 12 });
  }
  for (const chunk of wrapKeyValue('Issuer Signature', issuerSignature || 'N/A', 84)) {
    lines.push({ text: chunk, font: 'F1', size: 8.5, gap: 12 });
  }

  const streamOps = ['BT'];
  let y = 760;
  for (const line of lines) {
    if (y < 48) break;
    if (line.text) {
      streamOps.push(`/${line.font} ${line.size} Tf`);
      streamOps.push(`1 0 0 1 50 ${y} Tm`);
      streamOps.push(`(${escapePdfString(line.text)}) Tj`);
    }
    y -= line.gap;
  }
  streamOps.push('ET');
  const contentStream = `${streamOps.join('\n')}\n`;

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(contentStream, 'latin1')} >>\nstream\n${contentStream}endstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'latin1');
}

module.exports = {
  generateOfficialCertificatePdf,
  escapePdfString,
};
