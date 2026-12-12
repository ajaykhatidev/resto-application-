import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider, getHomePathForRole, useAuth } from './context/AuthContext';
import { CustomerMenuPage } from './pages/customer/CustomerMenuPage';
import { KitchenDisplayPage } from './pages/kitchen/KitchenDisplayPage';
import { LoginPage } from './pages/LoginPage';
import { CreateMenuPage } from './pages/restro-admin/CreateMenuPage';
import { EditMenuItemPage } from './pages/restro-admin/EditMenuItemPage';
import { EditStaffPage } from './pages/restro-admin/EditStaffPage';
import { RestroDashboard } from './pages/restro-admin/RestroDashboard';
import { RestroMenuPage } from './pages/restro-admin/RestroMenuPage';
import { RestroSettingsPage } from './pages/restro-admin/RestroSettingsPage';
import { RestroStaffPage } from './pages/restro-admin/RestroStaffPage';
import { RestroTablesPage } from './pages/restro-admin/RestroTablesPage';
import { RestroWhatsAppPage } from './pages/restro-admin/RestroWhatsAppPage';
import { CreateRestaurantPage } from './pages/super-admin/CreateRestaurantPage';
import { EditRestaurantPage } from './pages/super-admin/EditRestaurantPage';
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
      <Toaster richColors position="top-right" />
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
          <Route
            path="/super-admin/create"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                <CreateRestaurantPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/super-admin/restaurants/:id/edit"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                <EditRestaurantPage />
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
            path="/restro/menu"
            element={
              <ProtectedRoute allowedRoles={['RESTRO_ADMIN']}>
                <RestroMenuPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/restro/menu/create"
            element={
              <ProtectedRoute allowedRoles={['RESTRO_ADMIN']}>
                <CreateMenuPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/restro/menu/:id/edit"
            element={
              <ProtectedRoute allowedRoles={['RESTRO_ADMIN']}>
                <EditMenuItemPage />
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
            path="/restro/staff/:id/edit"
            element={
              <ProtectedRoute allowedRoles={['RESTRO_ADMIN']}>
                <EditStaffPage />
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
          <Route
            path="/restro/whatsapp"
            element={
              <ProtectedRoute allowedRoles={['RESTRO_ADMIN']}>
                <RestroWhatsAppPage />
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
