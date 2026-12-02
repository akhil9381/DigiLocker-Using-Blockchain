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
import { CredentialsPage } from './pages/user/CredentialsPage';
import { ConsentSharesPage } from './pages/user/ConsentSharesPage';
import { UserRequestsPage } from './pages/user/UserRequestsPage';
import { RequestDocumentsPage } from './pages/user/RequestDocumentsPage';
import { MyDocumentRequestsPage } from './pages/user/MyDocumentRequestsPage';
import { IssuerDashboard } from './pages/issuer/IssuerDashboard';
import { IssueCredentialPage } from './pages/issuer/IssueCredentialPage';
import { IssuerRequestsPage } from './pages/issuer/IssuerRequestsPage';
import { VerifierDashboard } from './pages/verifier/VerifierDashboard';
import { VerifyProofPage } from './pages/verifier/VerifyProofPage';
import { SharedAccessPage } from './pages/verifier/SharedAccessPage';
import { VerifierRequestsPage } from './pages/verifier/VerifierRequestsPage';
import { QrScannerPage } from './pages/verifier/QrScannerPage';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { AdminIssuersPage } from './pages/admin/AdminIssuersPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AdminMonitoringPage } from './pages/admin/AdminMonitoringPage';
import { AuditLogsPage } from './pages/shared/AuditLogsPage';
import { NotificationsPage } from './pages/shared/NotificationsPage';
import { ProfilePage } from './pages/shared/ProfilePage';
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
                <Route path="/user/request-documents" element={<RequestDocumentsPage />} />
                <Route path="/user/document-requests" element={<MyDocumentRequestsPage />} />
                <Route path="/user/documents" element={<DocumentsPage />} />
                <Route path="/user/credentials" element={<CredentialsPage />} />
                <Route path="/user/requests" element={<UserRequestsPage />} />
                <Route path="/user/consents" element={<ConsentSharesPage />} />
              </Route>
            </Route>

            <Route element={<ProtectedRoute allowedRoles={[ROLES.ISSUER]} />}>
              <Route element={<DashboardLayout />}>
                <Route path="/issuer/dashboard" element={<IssuerDashboard />} />
                <Route path="/issuer/requests" element={<IssuerRequestsPage />} />
                <Route path="/issuer/credentials" element={<IssueCredentialPage />} />
              </Route>
            </Route>

            <Route element={<ProtectedRoute allowedRoles={[ROLES.VERIFIER]} />}>
              <Route element={<DashboardLayout />}>
                <Route path="/verifier/dashboard" element={<VerifierDashboard />} />
                <Route path="/verifier/requests" element={<VerifierRequestsPage />} />
                <Route path="/verifier/verify" element={<VerifyProofPage />} />
                <Route path="/verifier/qr-verify" element={<QrScannerPage />} />
                <Route path="/verifier/shares" element={<SharedAccessPage />} />
              </Route>
            </Route>

            <Route element={<ProtectedRoute allowedRoles={[ROLES.ADMIN]} />}>
              <Route element={<DashboardLayout />}>
                <Route path="/admin/dashboard" element={<AdminDashboard />} />
                <Route path="/admin/issuers" element={<AdminIssuersPage />} />
                <Route path="/admin/users" element={<AdminUsersPage />} />
                <Route path="/admin/monitoring" element={<AdminMonitoringPage />} />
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
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/profile" element={<ProfilePage />} />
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
