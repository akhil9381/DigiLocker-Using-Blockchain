import { useState } from 'react';
import * as contractService from '../../services/contract.service';
import * as credentialService from '../../services/credential.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';

export function RevocationModal({ credential, isOpen, onClose, onRevoked }) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!credential) return;
    setError(null);

    if (reason.trim().length < 2) {
      setError('Provide a short revocation reason.');
      return;
    }

    setSubmitting(true);
    try {
      const txHash = await contractService.revokeCredentialOnChain({
        commitment: credential.commitment,
        reason: reason.trim(),
      });

      const updated = await credentialService.revokeCredential(credential.id, {
        txHash,
        reason: reason.trim(),
      });

      setReason('');
      onRevoked?.(updated);
      onClose?.();
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to revoke credential on-chain'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !submitting && onClose?.()}
      title="Revoke Credential On-Chain"
      subtitle="This writes an irreversible revocation event to CredentialRegistry.sol."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-sm text-slate-700">
          Revoking <span className="font-semibold text-slate-900">{credential?.title}</span> will
          immediately invalidate all future ZKP and status checks.
        </p>

        <div>
          <label htmlFor="revoke-reason" className="block text-sm font-medium text-slate-700">
            Revocation Reason
          </label>
          <input
            id="revoke-reason"
            type="text"
            required
            disabled={submitting}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Superseded by updated record"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        {error && (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" disabled={submitting} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" loading={submitting}>
            Sign & Revoke
          </Button>
        </div>
      </form>
    </Modal>
  );
}
