import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider, getHomePathForRole, useAuth } from './context/AuthContext';
import { CustomerMenuPage } from './pages/customer/CustomerMenuPage';
import { KitchenDisplayPage } from './pages/kitchen/KitchenDisplayPage';
import { LoginPage } from './pages/LoginPage';
import { RestroAnalyticsPage } from './pages/restro-admin/RestroAnalyticsPage';
import { RestroDashboard } from './pages/restro-admin/RestroDashboard';
import { RestroMenuPage } from './pages/restro-admin/RestroMenuPage';
import { RestroSettingsPage } from './pages/restro-admin/RestroSettingsPage';
import { RestroStaffPage } from './pages/restro-admin/RestroStaffPage';
import { RestroTablesPage } from './pages/restro-admin/RestroTablesPage';
import { SuperAdminDashboard } from './pages/super-admin/SuperAdminDashboard';
import { WaiterPage } from './pages/waiter/WaiterPage';
//
function RootRedirect() {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getHomePathForRole(user.role)} replace />;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/login" element={<LoginPage />} />

          {/* Public Customer QR Menu (No Login) */}
          <Route path="/menu/:slug/:qrToken" element={<CustomerMenuPage />} />

          {/* Super Administrator */}
          <Route
            path="/super-admin"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                <SuperAdminDashboard />
              </ProtectedRoute>
            }
          />

          {/* Restaurant Admin */}
          <Route
            path="/restro"
            element={
              <ProtectedRoute allowedRoles={['RESTRO_ADMIN']}>
                <RestroDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/restro/analytics"
            element={
              <ProtectedRoute allowedRoles={['RESTRO_ADMIN']}>
                <RestroAnalyticsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/restro/menu"
            element={
              <ProtectedRoute allowedRoles={['RESTRO_ADMIN']}>
                <RestroMenuPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/restro/tables"
            element={
              <ProtectedRoute allowedRoles={['RESTRO_ADMIN']}>
                <RestroTablesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/restro/staff"
            element={
              <ProtectedRoute allowedRoles={['RESTRO_ADMIN']}>
                <RestroStaffPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/restro/settings"
            element={
              <ProtectedRoute allowedRoles={['RESTRO_ADMIN']}>
                <RestroSettingsPage />
              </ProtectedRoute>
            }
          />

          {/* Kitchen Display */}
          <Route
            path="/kitchen"
            element={
              <ProtectedRoute allowedRoles={['KITCHEN', 'RESTRO_ADMIN']}>
                <KitchenDisplayPage />
              </ProtectedRoute>
            }
          />

          {/* Waiter Panel */}
          <Route
            path="/waiter"
            element={
              <ProtectedRoute allowedRoles={['WAITER', 'RESTRO_ADMIN']}>
                <WaiterPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
