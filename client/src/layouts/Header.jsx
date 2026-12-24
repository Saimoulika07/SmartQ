import { Link, useNavigate } from 'react-router-dom';
import { Clock, LogOut, User } from 'lucide-react';
import { Button } from '../components/index.js';
import { useAuth } from '../hooks/useAuth.js';
import { APP_NAME, ROLE_LABELS, USER_ROLES } from '../utils/constants.js';
import './MainLayout.css';

export function Header() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const brandTarget =
    user?.role === USER_ROLES.STAFF ? '/staff/queues' : '/';

  return (
    <header className="sq-header">
      <div className="container sq-header__inner">
        <Link to={brandTarget} className="sq-brand" aria-label={`${APP_NAME} Home`}>
          <span className="sq-brand__mark" aria-hidden="true">
            <Clock size={18} strokeWidth={2.25} />
          </span>
          <span className="sq-brand__name">{APP_NAME}</span>
        </Link>

        <nav className="sq-nav" aria-label="Primary navigation">
          {(!isAuthenticated || user?.role === USER_ROLES.CUSTOMER) && (
            <>
              <Link to="/" className="sq-nav__link">
                Home
              </Link>
              <Link to="/services" className="sq-nav__link">
                Services
              </Link>
            </>
          )}

          {isAuthenticated ? (
            <>
              {user?.role === USER_ROLES.CUSTOMER && (
                <>
                  <Link to="/my-queue" className="sq-nav__link">
                    My Queue
                  </Link>
                  <Link to="/my-appointments" className="sq-nav__link">
                    My Appointments
                  </Link>
                </>
              )}
              {user?.role === USER_ROLES.STAFF && (
                <Link to="/staff/queues" className="sq-nav__link">
                  My Queues
                </Link>
              )}
              {user?.role === USER_ROLES.SUPER_ADMIN && (
                <Link to="/super-admin" className="sq-nav__link">
                  Admin Console
                </Link>
              )}
              {user?.role === USER_ROLES.ORGANIZATION_ADMIN && (
                <Link
                  to={
                    user?.organization?.status === 'approved' && user?.organization?.isActive !== false
                      ? '/organization'
                      : '/organization/status'
                  }
                  className="sq-nav__link"
                >
                  Organization
                </Link>
              )}
              {user?.role !== USER_ROLES.SUPER_ADMIN && (
                <Link to="/account" className="sq-nav__link sq-nav__user">
                  <User size={15} aria-hidden="true" />
                  <span>My Account</span>
                </Link>
              )}
              <span className="sq-badge sq-badge--hide-mobile">
                {ROLE_LABELS[user?.role] || user?.role}
              </span>
              <Button variant="ghost" size="sm" onClick={handleLogout}>
                <LogOut size={15} aria-hidden="true" />
                Logout
              </Button>
            </>
          ) : (
            <>
              <Link to="/login" className="sq-nav__link">
                Sign In
              </Link>
              <Link to="/register">
                <Button variant="primary" size="sm">
                  Register
                </Button>
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
