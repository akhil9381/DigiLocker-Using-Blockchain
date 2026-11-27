import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { WalletProvider } from './contexts/WalletContext';
import { useAuth } from './hooks/useAuth';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { DashboardLayout } from './layouts/DashboardLayout';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { UserDashboard } from './pages/user/UserDashboard';
import { DocumentsPage } from './pages/user/DocumentsPage';
import { IssuerDashboard } from './pages/issuer/IssuerDashboard';
import { VerifierDashboard } from './pages/verifier/VerifierDashboard';
import { AuditLogsPage } from './pages/shared/AuditLogsPage';
import { NotFoundPage } from './pages/shared/NotFoundPage';
import { ROLE_HOME_ROUTES, ROLES } from './utils/constants';

function HomeRedirect() {
  const { isAuthenticated, loading, user } = useAuth();
  if (loading) {
    return null;
  }
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={ROLE_HOME_ROUTES[user.role] || '/user/dashboard'} replace />;
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <WalletProvider>
          <Routes>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            <Route element={<ProtectedRoute allowedRoles={[ROLES.USER]} />}>
              <Route element={<DashboardLayout />}>
                <Route path="/user/dashboard" element={<UserDashboard />} />
                <Route path="/user/documents" element={<DocumentsPage />} />
              </Route>
            </Route>

            <Route element={<ProtectedRoute allowedRoles={[ROLES.ISSUER]} />}>
              <Route element={<DashboardLayout />}>
                <Route path="/issuer/dashboard" element={<IssuerDashboard />} />
              </Route>
            </Route>

            <Route element={<ProtectedRoute allowedRoles={[ROLES.VERIFIER]} />}>
              <Route element={<DashboardLayout />}>
                <Route path="/verifier/dashboard" element={<VerifierDashboard />} />
              </Route>
            </Route>

            <Route
              element={
                <ProtectedRoute
                  allowedRoles={[ROLES.USER, ROLES.ISSUER, ROLES.VERIFIER, ROLES.ADMIN]}
                />
              }
            >
              <Route element={<DashboardLayout />}>
                <Route path="/audit" element={<AuditLogsPage />} />
              </Route>
            </Route>

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </WalletProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
