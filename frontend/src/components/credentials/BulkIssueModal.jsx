import { useState } from 'react';
import { Layers } from 'lucide-react';
import * as credentialService from '../../services/credential.service';
import * as contractService from '../../services/contract.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';

const SAMPLE_CSV = `subjectEmail,credentialType,title,degree,graduationYear,cgpa
alice@example.com,DEGREE_CERTIFICATE,B.Tech CS Degree,B.Tech Computer Science,2025,8.90
bob@example.com,MARKSHEET,Final Marksheet,B.Tech ECE,2025,8.25`;

function parseCsvRows(csvText) {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    throw new Error('Provide a header row plus at least one credential row.');
  }

  const headers = lines[0].split(',').map((h) => h.trim());
  const items = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const row = Object.fromEntries(headers.map((h, idx) => [h, cols[idx] ?? '']));
    if (!row.subjectEmail || !row.credentialType || !row.title) {
      throw new Error(`Row ${i} is missing subjectEmail, credentialType, or title.`);
    }

    const attributes = {};
    for (const [k, v] of Object.entries(row)) {
      if (['subjectEmail', 'credentialType', 'title'].includes(k) || v === '') continue;
      if (['graduationYear', 'birthYear', 'admissionYear', 'startYear', 'cgpa', 'gpa'].includes(k)) {
        const num = Number(v);
        if (Number.isNaN(num)) {
          throw new Error(`Row ${i}: "${k}" must be numeric (got "${v}").`);
        }
        attributes[k] = num;
      } else {
        attributes[k] = v;
      }
    }

    items.push({
      subjectEmail: row.subjectEmail,
      credentialType: row.credentialType,
      title: row.title,
      attributes,
    });
  }

  return items;
}

export function BulkIssueModal({ isOpen, onClose, onIssued }) {
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [stepLabel, setStepLabel] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);

    let items;
    try {
      items = parseCsvRows(csvText);
    } catch (err) {
      setError(err.message);
      return;
    }

    setSubmitting(true);
    try {
      setStepLabel(`1/3 Preparing commitments for ${items.length} credentials...`);
      const prepared = await credentialService.prepareBulkCredentials(items);

      setStepLabel('2/3 Confirm single batch transaction in MetaMask...');
      const txHash = await contractService.issueCredentialsBatchOnChain(prepared);

      setStepLabel('3/3 Encrypting claims and notifying citizens...');
      const created = await credentialService.issueBulkCredentials({
        txHash,
        items: prepared.map((p) => ({
          subjectEmail: p.subjectEmail,
          credentialType: p.credentialType,
          title: p.title,
          attributes: p.attributes,
          salt: p.salt,
          commitment: p.commitment,
          subjectHash: p.subjectHash,
          schemaHash: p.schemaHash,
          expiresAt: p.expiresAtUnix ? new Date(p.expiresAtUnix * 1000).toISOString() : undefined,
        })),
      });

      onIssued?.(created);
      onClose?.();
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Bulk credential issuance failed'));
    } finally {
      setSubmitting(false);
      setStepLabel(null);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !submitting && onClose?.()}
      title="Bulk Certificate Issuance"
      subtitle="Issues up to 50 credentials in a single on-chain issueCredentialsBatch transaction."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700">
            CSV Batch Payload (`subjectEmail,credentialType,title,...attributes`)
          </label>
          <textarea
            rows={7}
            value={csvText}
            disabled={submitting}
            onChange={(e) => setCsvText(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 p-3 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        {stepLabel && (
          <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-800">
            {stepLabel}
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" disabled={submitting} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            <Layers className="h-4 w-4" />
            Issue Batch On-Chain
          </Button>
        </div>
      </form>
    </Modal>
  );
}
