import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  FileCheck2,
  FolderLock,
  LayoutDashboard,
  LogOut,
  ScrollText,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { ROLE_LABELS, ROLES } from '../utils/constants';
import { truncateAddress } from '../utils/formatters';
import { Button } from '../components/common/Button';
import { StatusBadge } from '../components/common/StatusBadge';

function getNavItems(role) {
  switch (role) {
    case ROLES.USER:
      return [
        { to: '/user/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/user/documents', label: 'Documents', icon: FolderLock },
        { to: '/audit', label: 'Audit Logs', icon: ScrollText },
      ];
    case ROLES.ISSUER:
      return [
        { to: '/issuer/dashboard', label: 'Issuer Console', icon: FileCheck2 },
        { to: '/audit', label: 'Audit Logs', icon: ScrollText },
      ];
    case ROLES.VERIFIER:
      return [
        { to: '/verifier/dashboard', label: 'Verifier Console', icon: UserCheck },
        { to: '/audit', label: 'Audit Logs', icon: ScrollText },
      ];
    case ROLES.ADMIN:
      return [{ to: '/audit', label: 'Platform Audit', icon: ScrollText }];
    default:
      return [{ to: '/audit', label: 'Audit Logs', icon: ScrollText }];
  }
}

export function DashboardLayout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const navItems = getNavItems(user?.role);

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">DigiLocker ZKP</p>
            <p className="text-[11px] text-slate-500">Privacy-Preserving Vault</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-slate-200 p-4 text-xs text-slate-500">
          <div className="flex items-center gap-2 font-medium text-slate-700">
            <FolderLock className="h-4 w-4 text-indigo-600" />
            Phase 2 Foundation
          </div>
          <p className="mt-1">Documents, Credentials & ZKP modules plug in here next.</p>
        </div>
      </aside>

      <div className="flex flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold text-slate-900">{user?.fullName}</span>
            <StatusBadge status={user?.role} label={ROLE_LABELS[user?.role] || user?.role} />
            {user?.institutionName && (
              <span className="hidden text-xs text-slate-500 sm:inline">
                · {user.institutionName}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs text-slate-600 sm:inline">
              {user?.walletAddress
                ? `Wallet: ${truncateAddress(user.walletAddress)}`
                : 'Wallet unlinked'}
            </span>
            <Button variant="ghost" size="sm" onClick={handleLogout}>
              <LogOut className="h-4 w-4" />
              Sign out
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <nav className="mb-4 flex flex-wrap gap-2 md:hidden">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    isActive
                      ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`
                }
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="mx-auto max-w-6xl">{children || <Outlet />}</div>
        </main>
      </div>
    </div>
  );
}
