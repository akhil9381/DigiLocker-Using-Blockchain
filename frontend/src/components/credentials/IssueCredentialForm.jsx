import { useEffect, useMemo, useState } from 'react';
import { FilePlus2, Search } from 'lucide-react';
import * as credentialService from '../../services/credential.service';
import * as contractService from '../../services/contract.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import { CREDENTIAL_TYPES } from '../../utils/constants';
import { Button } from '../common/Button';

export function IssueCredentialForm({ disabled = false, onIssued }) {
  const [credentialType, setCredentialType] = useState(CREDENTIAL_TYPES[0].value);
  const [subjectEmail, setSubjectEmail] = useState('');
  const [studentQuery, setStudentQuery] = useState('');
  const [studentResults, setStudentResults] = useState([]);
  const [title, setTitle] = useState(CREDENTIAL_TYPES[0].label);
  const [attributes, setAttributes] = useState({});
  const [expiresAt, setExpiresAt] = useState('');
  const [attachmentFile, setAttachmentFile] = useState(null);

  const [stepLabel, setStepLabel] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const selectedSchema = useMemo(
    () => CREDENTIAL_TYPES.find((t) => t.value === credentialType) || CREDENTIAL_TYPES[0],
    [credentialType]
  );

  useEffect(() => {
    const q = studentQuery.trim();
    if (!q || q.length < 2) {
      setStudentResults([]);
      return undefined;
    }
    let active = true;
    const timer = setTimeout(() => {
      credentialService
        .searchStudents({ search: q, limit: 6 })
        .then((res) => {
          if (active) setStudentResults(res.students || []);
        })
        .catch(() => {
          if (active) setStudentResults([]);
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [studentQuery]);

  function handleTypeChange(nextType) {
    const schema = CREDENTIAL_TYPES.find((t) => t.value === nextType);
    setCredentialType(nextType);
    setTitle(schema?.label || '');
    setAttributes({});
    setError(null);
  }

  function handleAttributeChange(key, value) {
    setAttributes((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);

    const parsedAttributes = {};
    for (const field of selectedSchema.fields) {
      const raw = attributes[field.key];
      if (raw === undefined || String(raw).trim() === '') {
        continue;
      }
      if (field.type === 'number') {
        const num = Number(raw);
        if (Number.isNaN(num)) {
          setError(`${field.label} must be a valid number.`);
          return;
        }
        parsedAttributes[field.key] = num;
      } else {
        parsedAttributes[field.key] = String(raw).trim();
      }
    }

    if (Object.keys(parsedAttributes).length === 0) {
      setError('Enter at least one credential attribute.');
      return;
    }

    setSubmitting(true);
    try {
      setStepLabel('1/4 Preparing cryptographic commitment...');
      const prepared = await credentialService.prepareCredential({
        subjectEmail: subjectEmail.trim(),
        credentialType,
        title: title.trim(),
        attributes: parsedAttributes,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
      });

      setStepLabel('2/4 Signing digital attestation in MetaMask...');
      let issuerSignature;
      if (prepared.signatureMessage) {
        issuerSignature = await contractService.signCredentialMessage(prepared.signatureMessage);
      }

      setStepLabel('3/4 Anchoring commitment transaction in MetaMask...');
      const txHash = await contractService.issueCredentialOnChain({
        commitment: prepared.commitment,
        subjectHash: prepared.subjectHash,
        schemaHash: prepared.schemaHash,
        expiresAtUnix: prepared.expiresAtUnix,
      });

      setStepLabel('4/4 Storing encrypted credential & uploading attachment...');
      let created = await credentialService.issueCredential({
        subjectEmail: prepared.subjectEmail,
        credentialType: prepared.credentialType,
        title: prepared.title,
        attributes: prepared.attributes,
        salt: prepared.salt,
        commitment: prepared.commitment,
        subjectHash: prepared.subjectHash,
        schemaHash: prepared.schemaHash,
        issuerSignature,
        txHash,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
      });

      if (attachmentFile) {
        const fd = new FormData();
        fd.append('file', attachmentFile);
        created = await credentialService.uploadCredentialAttachment(created.id, fd);
      }

      setSubjectEmail('');
      setStudentQuery('');
      setStudentResults([]);
      setAttributes({});
      setExpiresAt('');
      setAttachmentFile(null);
      onIssued?.(created);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to issue credential'));
    } finally {
      setSubmitting(false);
      setStepLabel(null);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div>
        <h2 className="text-base font-semibold text-slate-900">Issue Signed On-Chain Credential</h2>
        <p className="mt-0.5 text-xs text-slate-500">{selectedSchema.description}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-sm font-medium text-slate-700">Credential Type</label>
          <select
            value={credentialType}
            onChange={(e) => handleTypeChange(e.target.value)}
            disabled={disabled || submitting}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          >
            {CREDENTIAL_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div className="relative">
          <label className="block text-sm font-medium text-slate-700">
            Student / Citizen Email
          </label>
          <div className="relative mt-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="email"
              required
              disabled={disabled || submitting}
              value={subjectEmail}
              onChange={(e) => {
                setSubjectEmail(e.target.value);
                setStudentQuery(e.target.value);
              }}
              placeholder="Search student name or type email..."
              className="block w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          {studentResults.length > 0 && (
            <div className="absolute z-20 mt-1 w-full rounded-lg border border-slate-200 bg-white shadow-lg">
              {studentResults.map((student) => (
                <button
                  key={student.id}
                  type="button"
                  onClick={() => {
                    setSubjectEmail(student.email);
                    setStudentQuery('');
                    setStudentResults([]);
                  }}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-indigo-50"
                >
                  <span className="font-medium text-slate-900">{student.fullName}</span>
                  <span className="text-slate-500">{student.email}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-sm font-medium text-slate-700">Credential Title</label>
          <input
            type="text"
            required
            disabled={disabled || submitting}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">
            Expiration Date (optional)
          </label>
          <input
            type="datetime-local"
            disabled={disabled || submitting}
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-600">
          Credential Attributes (Encrypted Off-Chain, Committed On-Chain)
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {selectedSchema.fields.map((field) => (
            <div key={field.key}>
              <label className="block text-xs font-medium text-slate-700">{field.label}</label>
              <input
                type={field.type}
                step={field.step}
                disabled={disabled || submitting}
                value={attributes[field.key] ?? ''}
                onChange={(e) => handleAttributeChange(field.key, e.target.value)}
                placeholder={field.placeholder}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-700">
          Optional Certificate Attachment (PDF / Image, encrypted before IPFS upload)
        </label>
        <label className="mt-1 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
          <FilePlus2 className="h-3.5 w-3.5 text-indigo-600" />
          {attachmentFile ? attachmentFile.name : 'Choose PDF or image (optional)'}
          <input
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp"
            disabled={disabled || submitting}
            onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
            className="hidden"
          />
        </label>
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

      <div className="flex justify-end">
        <Button type="submit" disabled={disabled} loading={submitting}>
          Sign & Issue Credential
        </Button>
      </div>
    </form>
  );
}
