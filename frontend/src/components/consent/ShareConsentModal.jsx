import { useEffect, useState } from 'react';
import { Share2 } from 'lucide-react';
import * as consentService from '../../services/consent.service';
import * as credentialService from '../../services/credential.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import { CREDENTIAL_TYPES } from '../../utils/constants';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';

export function ShareConsentModal({ isOpen, onClose, onCreated, resourceType, resource }) {
  const [verifierEmail, setVerifierEmail] = useState('');
  const [purpose, setPurpose] = useState('');
  const [expiresInHours, setExpiresInHours] = useState('24');
  const [maxAccessCount, setMaxAccessCount] = useState('');
  const [attributeKeys, setAttributeKeys] = useState([]);
  const [selectedAttributes, setSelectedAttributes] = useState([]);
  const [loadingKeys, setLoadingKeys] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isOpen || !resource) return undefined;
    let active = true;

    setVerifierEmail('');
    setPurpose('');
    setExpiresInHours('24');
    setMaxAccessCount('');
    setError(null);
    setSelectedAttributes([]);

    if (resourceType === 'CREDENTIAL') {
      setLoadingKeys(true);
      credentialService
        .getCredential(resource.id)
        .then((res) => {
          if (!active) return;
          const keys = Object.keys(res.claims?.attributes || {}).filter((k) => k !== 'salt');
          setAttributeKeys(keys);
          setSelectedAttributes(keys);
        })
        .catch(() => {
          if (!active) return;
          const fallback =
            CREDENTIAL_TYPES.find((t) => t.value === resource.credentialType)?.fields.map(
              (f) => f.key
            ) || [];
          setAttributeKeys(fallback);
          setSelectedAttributes(fallback);
        })
        .finally(() => {
          if (active) setLoadingKeys(false);
        });
    } else {
      setAttributeKeys([]);
    }

    return () => {
      active = false;
    };
  }, [isOpen, resource, resourceType]);

  function toggleAttribute(key) {
    setSelectedAttributes((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!resource) return;
    setError(null);

    if (purpose.trim().length < 2) {
      setError('Provide a brief purpose for this consent grant.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        verifierEmail: verifierEmail.trim(),
        resourceType,
        purpose: purpose.trim(),
        expiresInHours: Number(expiresInHours),
      };

      if (resourceType === 'DOCUMENT') {
        payload.documentId = resource.id;
      } else {
        payload.credentialId = resource.id;
        payload.allowedAttributes = selectedAttributes;
      }

      if (maxAccessCount && Number(maxAccessCount) >= 1) {
        payload.maxAccessCount = Number(maxAccessCount);
      }

      const created = await consentService.createConsent(payload);
      onCreated?.(created);
      onClose?.();
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to create consent share grant'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !submitting && onClose?.()}
      title="Grant Verifier Consent"
      subtitle={
        resource
          ? `Share "${resource.title}" with an authorized Verifier under a revocable, time-bound grant.`
          : ''
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700">Verifier Email</label>
          <input
            type="email"
            required
            disabled={submitting}
            value={verifierEmail}
            onChange={(e) => setVerifierEmail(e.target.value)}
            placeholder="verifier@organization.com"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700">Purpose of Sharing</label>
          <input
            type="text"
            required
            disabled={submitting}
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder="e.g. Employment background check"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">Access Window</label>
            <select
              disabled={submitting}
              value={expiresInHours}
              onChange={(e) => setExpiresInHours(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="1">1 hour</option>
              <option value="24">24 hours</option>
              <option value="72">3 days</option>
              <option value="168">7 days</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Max Views (optional)
            </label>
            <input
              type="number"
              min={1}
              max={100}
              disabled={submitting}
              value={maxAccessCount}
              onChange={(e) => setMaxAccessCount(e.target.value)}
              placeholder="Unlimited"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {resourceType === 'CREDENTIAL' && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-700">
              Selective Attribute Disclosure
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Choose only the attributes this verifier may inspect. Your blinding salt is never
              shared.
            </p>

            {loadingKeys ? (
              <p className="mt-2 text-xs text-slate-500">Loading credential fields...</p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {attributeKeys.map((key) => {
                  const checked = selectedAttributes.includes(key);
                  return (
                    <label
                      key={key}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                        checked
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                          : 'border-slate-300 bg-white text-slate-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAttribute(key)}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      {key}
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {error && (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" disabled={submitting} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            <Share2 className="h-4 w-4" />
            Grant Consent
          </Button>
        </div>
      </form>
    </Modal>
  );
}
