import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { extractApiErrorMessage } from '../../services/apiClient';
import { ROLE_HOME_ROUTES, ROLES, SELF_REGISTER_ROLES } from '../../utils/constants';
import { validateEmail, validatePassword } from '../../utils/validators';
import { AuthLayout } from '../../layouts/AuthLayout';
import { Button } from '../../components/common/Button';

export function RegisterPage() {
  const { isAuthenticated, user, register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: ROLES.USER,
    institutionName: '',
    institutionRegistrationId: '',
    organizationName: '',
  });
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated && user) {
    return <Navigate to={ROLE_HOME_ROUTES[user.role] || '/user/dashboard'} replace />;
  }

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);

    if (form.fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters');
      return;
    }

    const emailErr = validateEmail(form.email);
    if (emailErr) {
      setError(emailErr);
      return;
    }

    const passErr = validatePassword(form.password);
    if (passErr) {
      setError(passErr);
      return;
    }

    if (form.role === ROLES.ISSUER && form.institutionName.trim().length < 2) {
      setError('Institution name is required for ISSUER accounts');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
      };
      if (form.role === ROLES.ISSUER) {
        payload.institutionName = form.institutionName.trim();
        if (form.institutionRegistrationId.trim()) {
          payload.institutionRegistrationId = form.institutionRegistrationId.trim();
        }
      }
      if (form.role === ROLES.VERIFIER && form.organizationName.trim()) {
        payload.organizationName = form.organizationName.trim();
      }

      const createdUser = await register(payload);
      navigate(ROLE_HOME_ROUTES[createdUser.role] || '/user/dashboard', { replace: true });
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Registration failed'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Create your DigiLocker ZKP account"
      subtitle="Choose your role to get started"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-slate-700">Account Role</label>
          <div className="mt-2 grid gap-2">
            {SELF_REGISTER_ROLES.map((option) => {
              const selected = form.role === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => updateField('role', option.value)}
                  className={`rounded-xl border p-3 text-left transition ${
                    selected
                      ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="text-sm font-semibold text-slate-900">{option.label}</div>
                  <div className="mt-0.5 text-xs text-slate-600">{option.description}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label htmlFor="fullName" className="block text-sm font-medium text-slate-700">
            Full Name
          </label>
          <input
            id="fullName"
            type="text"
            required
            value={form.fullName}
            onChange={(e) => updateField('fullName', e.target.value)}
            placeholder="Alex Morgan"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        {form.role === ROLES.ISSUER && (
          <div className="space-y-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3">
            <div>
              <label
                htmlFor="institutionName"
                className="block text-xs font-semibold uppercase tracking-wide text-indigo-900"
              >
                Institution Name *
              </label>
              <input
                id="institutionName"
                type="text"
                required
                value={form.institutionName}
                onChange={(e) => updateField('institutionName', e.target.value)}
                placeholder="National Institute of Technology"
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label
                htmlFor="institutionRegistrationId"
                className="block text-xs font-medium text-slate-700"
              >
                Institution Registration ID (optional)
              </label>
              <input
                id="institutionRegistrationId"
                type="text"
                value={form.institutionRegistrationId}
                onChange={(e) => updateField('institutionRegistrationId', e.target.value)}
                placeholder="EDU-REG-2026"
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <p className="text-[11px] text-indigo-800">
              Note: New issuers require Administrator & on-chain `IssuerRegistry` approval before
              issuing credentials.
            </p>
          </div>
        )}

        {form.role === ROLES.VERIFIER && (
          <div className="rounded-xl border border-violet-100 bg-violet-50/40 p-3">
            <label
              htmlFor="organizationName"
              className="block text-xs font-semibold uppercase tracking-wide text-violet-900"
            >
              Organization / Company Name
            </label>
            <input
              id="organizationName"
              type="text"
              value={form.organizationName}
              onChange={(e) => updateField('organizationName', e.target.value)}
              placeholder="Acme Tech Recruiters"
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        )}

        <div>
          <label htmlFor="email" className="block text-sm font-medium text-slate-700">
            Email address
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={form.email}
            onChange={(e) => updateField('email', e.target.value)}
            placeholder="you@example.com"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label htmlFor="password" className="block text-sm font-medium text-slate-700">
            Password
          </label>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            required
            value={form.password}
            onChange={(e) => updateField('password', e.target.value)}
            placeholder="Min 8 chars with letter & number"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <Button type="submit" loading={submitting} className="w-full">
          Create account
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-slate-600">
        Already registered?{' '}
        <Link to="/login" className="font-semibold text-indigo-600 hover:text-indigo-500">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
