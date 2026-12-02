import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  ClipboardCheck,
  FileLock2,
  FilePlus2,
  FolderCheck,
  KeyRound,
  ScrollText,
  Shield,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import * as documentService from '../../services/document.service';
import * as documentRequestService from '../../services/documentRequest.service';
import * as credentialService from '../../services/credential.service';
import * as consentService from '../../services/consent.service';
import * as verificationRequestService from '../../services/verificationRequest.service';
import * as notificationService from '../../services/notification.service';
import { WalletLinkCard } from '../../components/common/WalletLinkCard';

export function UserDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState({
    documents: null,
    docRequestsTotal: null,
    docRequestsPending: null,
    credentials: null,
    consents: null,
    pendingRequests: null,
    unreadNotifications: null,
  });

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      documentService.listDocuments({ limit: 1 }),
      documentRequestService.getRequestStats(),
      credentialService.listCredentials({ status: 'ACTIVE', limit: 1 }),
      consentService.listConsents({ status: 'ACTIVE', limit: 1 }),
      verificationRequestService.listVerificationRequests({ status: 'PENDING', limit: 1 }),
      notificationService.listNotifications({ limit: 1, unreadOnly: 'true' }),
    ]).then(([docs, docReqs, creds, consents, reqs, notifs]) => {
      if (!active) return;
      const dr = docReqs.status === 'fulfilled' ? docReqs.value : null;
      setStats({
        documents: docs.status === 'fulfilled' ? (docs.value.pagination?.total ?? 0) : 0,
        docRequestsTotal: dr ? dr.total : 0,
        docRequestsPending: dr ? (dr.pending || 0) + (dr.underReview || 0) + (dr.additionalInfoRequired || 0) : 0,
        credentials: creds.status === 'fulfilled' ? (creds.value.pagination?.total ?? 0) : 0,
        consents: consents.status === 'fulfilled' ? (consents.value.pagination?.total ?? 0) : 0,
        pendingRequests: reqs.status === 'fulfilled' ? (reqs.value.pagination?.total ?? 0) : 0,
        unreadNotifications:
          notifs.status === 'fulfilled' ? (notifs.value.unreadCount ?? 0) : 0,
      });
    });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Citizen Vault Dashboard</h1>
        <p className="mt-1 text-sm text-slate-600">
          Welcome, {user?.fullName}. Request official documents from authorized issuers, manage
          encrypted files, share on-chain credentials, and generate Zero-Knowledge Proofs.
        </p>
      </div>

      <WalletLinkCard />

      {/* Prominent Dual Acquisition Banner: Request Documents vs Upload Manually */}
      <div className="rounded-xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-white to-sky-50 p-5 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Acquire Documents into Your Vault
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Choose whether to request a digitally signed official credential directly from an
              authorized institution or upload personal documents manually with AES-256-GCM.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/user/request-documents"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-500"
            >
              <FilePlus2 className="h-4 w-4" />
              Request Documents
            </Link>
            <Link
              to="/user/documents?upload=1"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Upload className="h-4 w-4" />
              Upload Documents
            </Link>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Link
          to="/user/request-documents"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
        >
          <div className="flex items-center justify-between">
            <FilePlus2 className="h-6 w-6 text-indigo-600" />
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
              Issuer Portal
            </span>
          </div>
          <h3 className="mt-3 text-base font-semibold text-slate-900">Request Documents</h3>
          <p className="mt-1 text-xs text-slate-600">
            Request degree certificates, marksheets, or IDs from verified institutions.
          </p>
        </Link>

        <Link
          to="/user/document-requests"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
        >
          <div className="flex items-center justify-between">
            <FolderCheck className="h-6 w-6 text-indigo-600" />
            {stats.docRequestsTotal !== null && (
              <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-700">
                {stats.docRequestsPending > 0
                  ? `${stats.docRequestsPending} active`
                  : `${stats.docRequestsTotal} total`}
              </span>
            )}
          </div>
          <h3 className="mt-3 text-base font-semibold text-slate-900">My Requests</h3>
          <p className="mt-1 text-xs text-slate-600">
            Track issuer review progress, resubmit details, and open newly issued credentials.
          </p>
        </Link>

        <Link
          to="/user/documents"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
        >
          <div className="flex items-center justify-between">
            <FileLock2 className="h-6 w-6 text-indigo-600" />
            {stats.documents !== null && (
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                {stats.documents} stored
              </span>
            )}
          </div>
          <h3 className="mt-3 text-base font-semibold text-slate-900">Encrypted Documents</h3>
          <p className="mt-1 text-xs text-slate-600">
            View both Holder Uploaded and Issuer Issued files, preview, and anchor hashes.
          </p>
        </Link>

        <Link
          to="/user/credentials"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
        >
          <div className="flex items-center justify-between">
            <KeyRound className="h-6 w-6 text-indigo-600" />
            {stats.credentials !== null && (
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                {stats.credentials} active
              </span>
            )}
          </div>
          <h3 className="mt-3 text-base font-semibold text-slate-900">Verifiable Credentials</h3>
          <p className="mt-1 text-xs text-slate-600">
            Generate QR verification codes, inspect claims, and generate 4 types of ZKP proofs.
          </p>
        </Link>

        <Link
          to="/user/requests"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
        >
          <div className="flex items-center justify-between">
            <ClipboardCheck className="h-6 w-6 text-indigo-600" />
            {stats.pendingRequests !== null && (
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                {stats.pendingRequests} pending
              </span>
            )}
          </div>
          <h3 className="mt-3 text-base font-semibold text-slate-900">Verification Requests</h3>
          <p className="mt-1 text-xs text-slate-600">
            Review verifier requests and respond with Zero-Knowledge Proofs or selective consent.
          </p>
        </Link>

        <Link
          to="/user/consents"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
        >
          <div className="flex items-center justify-between">
            <ScrollText className="h-6 w-6 text-indigo-600" />
            {stats.consents !== null && (
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                {stats.consents} active
              </span>
            )}
          </div>
          <h3 className="mt-3 text-base font-semibold text-slate-900">Consent & Sharing</h3>
          <p className="mt-1 text-xs text-slate-600">
            Grant time-bound verifier access, pick exact attributes, and revoke anytime.
          </p>
        </Link>

        <Link
          to="/notifications"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
        >
          <div className="flex items-center justify-between">
            <Bell className="h-6 w-6 text-indigo-600" />
            {stats.unreadNotifications !== null && (
              <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-700">
                {stats.unreadNotifications} unread
              </span>
            )}
          </div>
          <h3 className="mt-3 text-base font-semibold text-slate-900">Notifications</h3>
          <p className="mt-1 text-xs text-slate-600">
            Stay updated when institutions issue credentials or verifiers request access.
          </p>
        </Link>

        <Link
          to="/audit"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
        >
          <Shield className="h-6 w-6 text-indigo-600" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">Audit & ZKP History</h3>
          <p className="mt-1 text-xs text-slate-600">
            Review every document access, anchor transaction, consent grant, and verification log.
          </p>
        </Link>
      </div>
    </div>
  );
}
