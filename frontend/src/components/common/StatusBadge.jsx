const TONE_MAP = {
  SUCCESS: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  ACTIVE: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  APPROVED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  VALID: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  VERIFIED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  ANCHORED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  ISSUED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  UNDER_REVIEW: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  ADDITIONAL_INFO_REQUIRED: 'bg-orange-50 text-orange-800 ring-orange-600/20',
  PENDING: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  EXPIRED: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  EXPIRED_ON_CHAIN: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  CANCELLED: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  HOLDER_UPLOADED: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  ISSUER_ISSUED: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  FAILURE: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  REVOKED: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  REJECTED: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  INVALID_PROOF: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  REVOKED_ON_CHAIN: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  NOT_FOUND_ON_CHAIN: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  INVALID_ISSUER_SIGNATURE: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  ISSUER_SUSPENDED: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  USER: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  ISSUER: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  VERIFIER: 'bg-violet-50 text-violet-700 ring-violet-600/20',
  ADMIN: 'bg-slate-800 text-white ring-slate-700',
};

export function StatusBadge({ status, label }) {
  const key = String(status || '').toUpperCase();
  const tone = TONE_MAP[key] || 'bg-slate-100 text-slate-700 ring-slate-500/20';

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${tone}`}
    >
      {label || status}
    </span>
  );
}
