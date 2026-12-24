import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { USER_ROLES } from '../../utils/constants.js';
import { Loading } from '../Loading/Loading.jsx';

export function ProtectedRoute({ children, allowedRoles, requireApprovedOrg = false }) {
  const { user, isAuthenticated, isInitializing } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return (
      <div className="container">
        <Loading label="Restoring your SmartQ session..." size="lg" fullPage />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Staff accounts created with a temporary password must change it on first login.
  if (user?.mustChangePassword && location.pathname !== '/account') {
    return <Navigate to="/account?forcePasswordChange=1" replace />;
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !allowedRoles.includes(user?.role)) {
    return <Navigate to="/unauthorized" state={{ from: location }} replace />;
  }

  if (
    requireApprovedOrg &&
    user?.role === USER_ROLES.ORGANIZATION_ADMIN &&
    (user?.organization?.status !== 'approved' || user?.organization?.isActive === false)
  ) {
    return <Navigate to="/organization/status" replace />;
  }

  return children;
}
