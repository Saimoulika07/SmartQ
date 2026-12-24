import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import {
  Briefcase,
  Building2,
  Calendar,
  Clock,
  GitBranch,
  Layers,
  LayoutDashboard,
  SlidersHorizontal,
  Ticket,
  Users,
} from 'lucide-react';
import { ProtectedRoute } from '../components/index.js';
import { useAuth } from '../hooks/useAuth.js';
import { DashboardLayout, MainLayout } from '../layouts/index.js';
import {
  AccountPage,
  AvailableServicesPage,
  BookAppointmentPage,
  BranchesPage,
  DepartmentsPage,
  ForgotPasswordPage,
  HomePage,
  LoginPage,
  MyAppointmentsPage,
  MyQueuePage,
  NotFoundPage,
  OrgAppointmentSettingsPage,
  OrgAppointmentsPage,
  OrganizationStatusPage,
  OrgDashboardPage,
  OrgProfilePage,
  QueueManagementPage,
  QueueSessionDetailPage,
  RegisterCustomerPage,
  RegisterOrganizationPage,
  ServicesPage,
  StaffPage,
  SuperAdminDashboardPage,
  SuperAdminOrganizationDetailPage,
  SuperAdminOrganizationsPage,
  UnauthorizedPage,
  VerifyEmailPage,
} from '../pages/index.js';
import { USER_ROLES } from '../utils/constants.js';

const SUPER_ADMIN_NAV = [
  { to: '/super-admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/super-admin/pending', label: 'Pending Approvals', icon: Clock },
  { to: '/super-admin/organizations', label: 'Organizations', icon: Building2 },
];

const ORG_ADMIN_NAV = [
  { to: '/organization', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/organization/profile', label: 'Organization', icon: Building2 },
  { to: '/organization/branches', label: 'Branches', icon: GitBranch },
  { to: '/organization/departments', label: 'Departments', icon: Layers },
  { to: '/organization/services', label: 'Services', icon: Briefcase },
  { to: '/organization/staff', label: 'Staff', icon: Users },
  { to: '/organization/queues', label: 'Queues', icon: Ticket },
  { to: '/organization/appointments', label: 'Appointments', icon: Calendar },
  { to: '/organization/appointment-settings', label: 'Scheduling', icon: SlidersHorizontal },
];

const STAFF_NAV = [
  { to: '/staff/queues', label: 'My Queues', icon: Ticket },
];

function ServicesRouteGuard() {
  const { user, isInitializing } = useAuth();
  if (isInitializing) return null;
  if (user?.role === USER_ROLES.STAFF) {
    return <Navigate to="/staff/queues" replace />;
  }
  return <AvailableServicesPage />;
}

function BookAppointmentRouteGuard() {
  const { user, isInitializing } = useAuth();
  if (isInitializing) return null;
  if (user?.role === USER_ROLES.STAFF) {
    return <Navigate to="/staff/queues" replace />;
  }
  return <BookAppointmentPage />;
}

function AccountRouteGuard() {
  const { user, isInitializing } = useAuth();
  if (isInitializing) return null;
  if (user?.role === USER_ROLES.SUPER_ADMIN) {
    return <Navigate to="/super-admin" replace />;
  }
  return <AccountPage />;
}

function StaffShell() {
  const { user } = useAuth();
  return (
    <DashboardLayout
      title="Staff Desk"
      subtitle={user?.organization?.name || 'Assigned Queues'}
      navItems={STAFF_NAV}
    />
  );
}

function OrgAdminShell() {
  const { user } = useAuth();
  return (
    <DashboardLayout
      title="Organization"
      subtitle={user?.organization?.name || 'Workspace'}
      navItems={ORG_ADMIN_NAV}
    />
  );
}

export function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<MainLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/services" element={<ServicesRouteGuard />} />
          <Route path="/appointments/book" element={<BookAppointmentRouteGuard />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterCustomerPage />} />
          <Route path="/register/organization" element={<RegisterOrganizationPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />

          <Route
            path="/my-queue"
            element={
              <ProtectedRoute allowedRoles={[USER_ROLES.CUSTOMER]}>
                <MyQueuePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-appointments"
            element={
              <ProtectedRoute allowedRoles={[USER_ROLES.CUSTOMER]}>
                <MyAppointmentsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/account"
            element={
              <ProtectedRoute>
                <AccountRouteGuard />
              </ProtectedRoute>
            }
          />

          {/* Super Admin Console */}
          <Route
            path="/super-admin"
            element={
              <ProtectedRoute allowedRoles={[USER_ROLES.SUPER_ADMIN]}>
                <DashboardLayout
                  title="Administrator"
                  subtitle="Platform Console"
                  navItems={SUPER_ADMIN_NAV}
                />
              </ProtectedRoute>
            }
          >
            <Route index element={<SuperAdminDashboardPage />} />
            <Route
              path="pending"
              element={
                <SuperAdminOrganizationsPage
                  lockedStatus="pending_approval"
                  pageTitle="Pending Approval Management"
                />
              }
            />
            <Route path="organizations" element={<SuperAdminOrganizationsPage />} />
            <Route path="organizations/:id" element={<SuperAdminOrganizationDetailPage />} />
          </Route>

          {/* Organization Admin Status Screen (accessible for pending/rejected/suspended) */}
          <Route
            path="/organization/status"
            element={
              <ProtectedRoute allowedRoles={[USER_ROLES.ORGANIZATION_ADMIN]}>
                <OrganizationStatusPage />
              </ProtectedRoute>
            }
          />

          {/* Approved Organization Admin Workspace */}
          <Route
            path="/organization"
            element={
              <ProtectedRoute allowedRoles={[USER_ROLES.ORGANIZATION_ADMIN]} requireApprovedOrg>
                <OrgAdminShell />
              </ProtectedRoute>
            }
          >
            <Route index element={<OrgDashboardPage />} />
            <Route path="profile" element={<OrgProfilePage />} />
            <Route path="branches" element={<BranchesPage />} />
            <Route path="departments" element={<DepartmentsPage />} />
            <Route path="services" element={<ServicesPage />} />
            <Route path="staff" element={<StaffPage />} />
            <Route path="queues" element={<QueueManagementPage basePath="/organization/queues" />} />
            <Route
              path="queues/:sessionId"
              element={<QueueSessionDetailPage basePath="/organization/queues" />}
            />
            <Route path="appointments" element={<OrgAppointmentsPage />} />
            <Route path="appointment-settings" element={<OrgAppointmentSettingsPage />} />
          </Route>

          {/* Staff Queue Console */}
          <Route
            path="/staff"
            element={
              <ProtectedRoute allowedRoles={[USER_ROLES.STAFF]}>
                <StaffShell />
              </ProtectedRoute>
            }
          >
            <Route path="queues" element={<QueueManagementPage basePath="/staff/queues" />} />
            <Route
              path="queues/:sessionId"
              element={<QueueSessionDetailPage basePath="/staff/queues" />}
            />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
