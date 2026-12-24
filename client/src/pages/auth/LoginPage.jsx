import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { Alert, Button, Input, Loading } from '../../components/index.js';
import { useAuth } from '../../hooks/useAuth.js';
import { USER_ROLES } from '../../utils/constants.js';
import './AuthPages.css';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const getDefaultRouteForUser = (user) => {
  if (!user) return '/account';
  if (user.mustChangePassword) return '/account?forcePasswordChange=1';
  if (user.role === USER_ROLES.SUPER_ADMIN) return '/super-admin';
  if (user.role === USER_ROLES.ORGANIZATION_ADMIN) {
    return user.organization?.status === 'approved' && user.organization?.isActive !== false
      ? '/organization'
      : '/organization/status';
  }
  if (user.role === USER_ROLES.STAFF) return '/staff/queues';
  if (user.role === USER_ROLES.CUSTOMER) return '/my-queue';
  return '/account';
};

export function LoginPage() {
  const { user, login, isAuthenticated, isInitializing } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = location.state?.from?.pathname;

  const [form, setForm] = useState({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [errorMessage, setErrorMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (isInitializing) {
    return (
      <div className="container">
        <Loading label="Checking existing session..." fullPage />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={fromPath || getDefaultRouteForUser(user)} replace />;
  }

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    if (errorMessage) setErrorMessage('');
  };

  const validate = () => {
    const errors = {};
    if (!EMAIL_PATTERN.test(form.email.trim())) {
      errors.email = 'Please enter a valid email address';
    }
    if (!form.password) {
      errors.password = 'Password is required';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    setErrorMessage('');

    try {
      const signedInUser = await login({
        email: form.email.trim().toLowerCase(),
        password: form.password,
      });
      const target = fromPath || getDefaultRouteForUser(signedInUser);
      navigate(target, { replace: true });
    } catch (error) {
      if (Array.isArray(error.details)) {
        const nextErrors = {};
        error.details.forEach((detail) => {
          if (detail.field) nextErrors[detail.field] = detail.message;
        });
        setFieldErrors(nextErrors);
      }
      setErrorMessage(error.message || 'Unable to sign in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container sq-auth">
      <div className="card sq-auth__card">
        <div className="sq-auth__header">
          <div className="sq-auth__icon" aria-hidden="true">
            <LogIn size={22} />
          </div>
          <h1 className="sq-auth__title">Sign in to SmartQ</h1>
          <p className="sq-auth__subtitle">
            Access your account securely to manage queues, appointments, or organization setup.
          </p>
        </div>

        {errorMessage && <Alert variant="error">{errorMessage}</Alert>}

        <form className="sq-auth__form" onSubmit={handleSubmit} noValidate>
          <Input
            label="Email address"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={form.email}
            onChange={handleChange}
            error={fieldErrors.email}
            required
          />

          <Input
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={form.password}
            onChange={handleChange}
            error={fieldErrors.password}
            required
          />

          <div className="sq-auth__links-row">
            <Link to="/forgot-password" className="sq-auth__link">
              Forgot password?
            </Link>
          </div>

          <Button type="submit" variant="primary" size="lg" fullWidth disabled={submitting}>
            {submitting ? (
              <Loading label="Signing in..." size="sm" />
            ) : (
              'Sign In'
            )}
          </Button>
        </form>

        <div className="sq-auth__footer">
          <p>
            New customer? <Link to="/register">Create a customer account</Link>
          </p>
          <p>
            Registering an organization?{' '}
            <Link to="/register/organization">Organization admin signup</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
