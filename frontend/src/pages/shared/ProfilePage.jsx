import { useEffect, useState } from 'react';
import { KeyRound, Plus, Save, ShieldCheck, Trash2, UserCircle2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import * as authService from '../../services/auth.service';
import { extractApiErrorMessage } from '../../services/apiClient';
import {
  CREDENTIAL_TYPES,
  INSTITUTION_TYPES,
  ROLE_LABELS,
  ROLES,
} from '../../utils/constants';
import { Button } from '../../components/common/Button';
import { StatusBadge } from '../../components/common/StatusBadge';
import { WalletLinkCard } from '../../components/common/WalletLinkCard';

export function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const [profileForm, setProfileForm] = useState({
    fullName: '',
    phone: '',
    bio: '',
    institutionName: '',
    institutionRegistrationId: '',
    institutionType: 'UNIVERSITY',
    authorizedDocumentTypes: [],
    authorizedPersonnel: [],
    organizationName: '',
  });
  const [newOfficer, setNewOfficer] = useState({
    name: '',
    email: '',
    roleTitle: 'Verification Officer',
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileBanner, setProfileBanner] = useState(null);

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [changingPw, setChangingPw] = useState(false);
  const [pwBanner, setPwBanner] = useState(null);

  useEffect(() => {
    if (!user) return;
    setProfileForm({
      fullName: user.fullName || '',
      phone: user.phone || '',
      bio: user.bio || '',
      institutionName: user.institutionName || '',
      institutionRegistrationId: user.institutionRegistrationId || '',
      institutionType: user.institutionType || 'UNIVERSITY',
      authorizedDocumentTypes: Array.isArray(user.authorizedDocumentTypes)
        ? user.authorizedDocumentTypes
        : [],
      authorizedPersonnel: Array.isArray(user.authorizedPersonnel) ? user.authorizedPersonnel : [],
      organizationName: user.organizationName || '',
    });
  }, [user]);

  function toggleDocType(typeValue) {
    setProfileForm((prev) => {
      const exists = prev.authorizedDocumentTypes.includes(typeValue);
      return {
        ...prev,
        authorizedDocumentTypes: exists
          ? prev.authorizedDocumentTypes.filter((t) => t !== typeValue)
          : [...prev.authorizedDocumentTypes, typeValue],
      };
    });
  }

  function handleAddOfficer() {
    if (newOfficer.name.trim().length < 2 || !newOfficer.email.trim()) return;
    setProfileForm((prev) => ({
      ...prev,
      authorizedPersonnel: [
        ...prev.authorizedPersonnel,
        {
          name: newOfficer.name.trim(),
          email: newOfficer.email.trim().toLowerCase(),
          roleTitle: newOfficer.roleTitle.trim() || 'Verification Officer',
          active: true,
        },
      ],
    }));
    setNewOfficer({ name: '', email: '', roleTitle: 'Verification Officer' });
  }

  function handleRemoveOfficer(email) {
    setProfileForm((prev) => ({
      ...prev,
      authorizedPersonnel: prev.authorizedPersonnel.filter((p) => p.email !== email),
    }));
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    setProfileBanner(null);
    setSavingProfile(true);
    try {
      const payload = {
        fullName: profileForm.fullName.trim(),
        phone: profileForm.phone.trim(),
        bio: profileForm.bio.trim(),
        organizationName: profileForm.organizationName.trim(),
      };
      if (user?.role === ROLES.ISSUER) {
        payload.institutionName = profileForm.institutionName.trim();
        payload.institutionRegistrationId = profileForm.institutionRegistrationId.trim();
        payload.institutionType = profileForm.institutionType;
        payload.authorizedDocumentTypes = profileForm.authorizedDocumentTypes;
        payload.authorizedPersonnel = profileForm.authorizedPersonnel;
      }
      await authService.updateProfile(payload);
      await refreshUser();
      setProfileBanner({ type: 'success', message: 'Profile updated successfully.' });
    } catch (err) {
      setProfileBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to update profile'),
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setPwBanner(null);

    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwBanner({ type: 'error', message: 'New password and confirmation do not match.' });
      return;
    }

    setChangingPw(true);
    try {
      await authService.changePassword({
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwBanner({ type: 'success', message: 'Password updated successfully.' });
    } catch (err) {
      setPwBanner({
        type: 'error',
        message: extractApiErrorMessage(err, 'Failed to change password'),
      });
    } finally {
      setChangingPw(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Account & Security Settings</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your profile identity, linked Ethereum wallet, and password.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={user?.role} label={ROLE_LABELS[user?.role] || user?.role} />
          {user?.role === ROLES.ISSUER && (
            <StatusBadge
              status={user?.issuerApprovalStatus || 'PENDING'}
              label={`Approval: ${user?.issuerApprovalStatus || 'PENDING'}`}
            />
          )}
        </div>
      </div>

      <WalletLinkCard />

      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleSaveProfile}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="flex items-center gap-2">
            <UserCircle2 className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">Profile Details</h2>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Email Address</label>
            <input
              type="email"
              disabled
              value={user?.email || ''}
              className="mt-1 block w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Full Name</label>
            <input
              type="text"
              required
              value={profileForm.fullName}
              onChange={(e) => setProfileForm((p) => ({ ...p, fullName: e.target.value }))}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {user?.role === ROLES.ISSUER && (
            <div className="space-y-4 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Institution Name
                  </label>
                  <input
                    type="text"
                    required
                    value={profileForm.institutionName}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, institutionName: e.target.value }))
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Registration ID
                  </label>
                  <input
                    type="text"
                    value={profileForm.institutionRegistrationId}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, institutionRegistrationId: e.target.value }))
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Institution Type
                </label>
                <select
                  value={profileForm.institutionType}
                  onChange={(e) =>
                    setProfileForm((p) => ({ ...p, institutionType: e.target.value }))
                  }
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  {INSTITUTION_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Authorized Credential Types (leave unchecked to accept all types)
                </label>
                <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {CREDENTIAL_TYPES.map((ct) => (
                    <label key={ct.value} className="flex items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={profileForm.authorizedDocumentTypes.includes(ct.value)}
                        onChange={() => toggleDocType(ct.value)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                      />
                      {ct.label}
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-2 border-t border-indigo-100 pt-3">
                <label className="block text-xs font-medium text-slate-700">
                  Authorized Issuer Officers Roster
                </label>
                {profileForm.authorizedPersonnel.length > 0 && (
                  <ul className="space-y-1.5">
                    {profileForm.authorizedPersonnel.map((officer) => (
                      <li
                        key={officer.email}
                        className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-xs"
                      >
                        <span>
                          <strong>{officer.name}</strong> · {officer.roleTitle} ({officer.email})
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveOfficer(officer.email)}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Remove officer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="grid gap-2 sm:grid-cols-4">
                  <input
                    type="text"
                    value={newOfficer.name}
                    onChange={(e) => setNewOfficer((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Officer name"
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                  <input
                    type="email"
                    value={newOfficer.email}
                    onChange={(e) => setNewOfficer((p) => ({ ...p, email: e.target.value }))}
                    placeholder="Officer email"
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                  <input
                    type="text"
                    value={newOfficer.roleTitle}
                    onChange={(e) => setNewOfficer((p) => ({ ...p, roleTitle: e.target.value }))}
                    placeholder="Role title"
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                  <Button type="button" size="sm" variant="secondary" onClick={handleAddOfficer}>
                    <Plus className="h-3.5 w-3.5" />
                    Add Officer
                  </Button>
                </div>
              </div>
            </div>
          )}

          {user?.role === ROLES.VERIFIER && (
            <div>
              <label className="block text-sm font-medium text-slate-700">Organization Name</label>
              <input
                type="text"
                value={profileForm.organizationName}
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, organizationName: e.target.value }))
                }
                placeholder="e.g. Acme Hiring & Compliance"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700">Phone Number</label>
            <input
              type="text"
              value={profileForm.phone}
              onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
              placeholder="+91 98765 43210"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Short Bio / Note</label>
            <textarea
              rows={2}
              value={profileForm.bio}
              onChange={(e) => setProfileForm((p) => ({ ...p, bio: e.target.value }))}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {profileBanner && (
            <div
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                profileBanner.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>{profileBanner.message}</span>
            </div>
          )}

          <div className="flex justify-end">
            <Button type="submit" loading={savingProfile}>
              <Save className="h-4 w-4" />
              Save Profile
            </Button>
          </div>
        </form>

        <form
          onSubmit={handleChangePassword}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">Change Password</h2>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Current Password</label>
            <input
              type="password"
              required
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm((p) => ({ ...p, currentPassword: e.target.value }))}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">New Password</label>
            <input
              type="password"
              required
              value={pwForm.newPassword}
              onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))}
              placeholder="Min 8 chars with letter and number"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Confirm New Password
            </label>
            <input
              type="password"
              required
              value={pwForm.confirmPassword}
              onChange={(e) => setPwForm((p) => ({ ...p, confirmPassword: e.target.value }))}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {pwBanner && (
            <div
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                pwBanner.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>{pwBanner.message}</span>
            </div>
          )}

          <div className="flex justify-end">
            <Button type="submit" variant="secondary" loading={changingPw}>
              <KeyRound className="h-4 w-4" />
              Update Password
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
