import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Building2, UserPlus } from 'lucide-react';
import { Alert, Button, Input, Loading } from '../../components/index.js';
import { useAuth } from '../../hooks/useAuth.js';
import { USER_ROLES } from '../../utils/constants.js';
import './AuthPages.css';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[+]?[\d\s\-()]{7,20}$/;
const STRONG_PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,128}$/;

export function RegisterOrganizationPage() {
  const { register, isAuthenticated, isInitializing } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    organizationName: '',
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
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
    return <Navigate to="/account" replace />;
  }

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    if (errorMessage) setErrorMessage('');
  };

  const validate = () => {
    const errors = {};
    if (form.organizationName.trim().length < 2) {
      errors.organizationName = 'Organization name must be at least 2 characters';
    }
    if (form.name.trim().length < 2) {
      errors.name = 'Admin full name must be at least 2 characters';
    }
    if (!EMAIL_PATTERN.test(form.email.trim())) {
      errors.email = 'Please enter a valid email address';
    }
    if (!PHONE_PATTERN.test(form.phone.trim())) {
      errors.phone = 'Please enter a valid phone number (7–20 digits)';
    }
    if (!STRONG_PASSWORD_PATTERN.test(form.password)) {
      errors.password = 'Use 8+ characters with uppercase, lowercase, and a number';
    }
    if (form.confirmPassword !== form.password) {
      errors.confirmPassword = 'Passwords do not match';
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
      await register({
        organizationName: form.organizationName.trim(),
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
        role: USER_ROLES.ORGANIZATION_ADMIN,
      });
      navigate('/account', { replace: true });
    } catch (error) {
      if (Array.isArray(error.details)) {
        const nextErrors = {};
        error.details.forEach((detail) => {
          if (detail.field) nextErrors[detail.field] = detail.message;
        });
        setFieldErrors(nextErrors);
      }
      setErrorMessage(error.message || 'Unable to register your organization.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container sq-auth">
      <div className="card sq-auth__card sq-auth__card--wide">
        <div className="sq-auth__header">
          <div className="sq-auth__icon sq-auth__icon--teal" aria-hidden="true">
            <Building2 size={22} />
          </div>
          <h1 className="sq-auth__title">Register Your Organization</h1>
          <p className="sq-auth__subtitle">
            Submit your organization details for Administrator approval to manage branches,
            departments, and queues.
          </p>
        </div>

        <nav className="sq-auth__tabs" aria-label="Account type">
          <Link to="/register" className="sq-auth__tab">
            <UserPlus size={14} aria-hidden="true" />
            Customer
          </Link>
          <Link
            to="/register/organization"
            className="sq-auth__tab sq-auth__tab--active"
            aria-current="page"
          >
            <Building2 size={14} aria-hidden="true" />
            Organization Admin
          </Link>
        </nav>

        <Alert variant="info">
          New organizations are created with a <strong>Pending Approval</strong> status until
          reviewed by a SmartQ Administrator.
        </Alert>

        {errorMessage && <Alert variant="error">{errorMessage}</Alert>}

        <form className="sq-auth__form" onSubmit={handleSubmit} noValidate>
          <Input
            label="Organization name"
            name="organizationName"
            type="text"
            placeholder="CityCare Health Clinic"
            value={form.organizationName}
            onChange={handleChange}
            error={fieldErrors.organizationName}
            required
          />

          <Input
            label="Admin full name"
            name="name"
            type="text"
            autoComplete="name"
            placeholder="Jordan Lee"
            value={form.name}
            onChange={handleChange}
            error={fieldErrors.name}
            required
          />

          <div className="sq-auth__row">
            <Input
              label="Work email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="admin@organization.com"
              value={form.email}
              onChange={handleChange}
              error={fieldErrors.email}
              required
            />

            <Input
              label="Contact phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              placeholder="+1 555 010 9080"
              value={form.phone}
              onChange={handleChange}
              error={fieldErrors.phone}
              required
            />
          </div>

          <div className="sq-auth__row">
            <Input
              label="Password"
              name="password"
              type="password"
              autoComplete="new-password"
              placeholder="Min. 8 characters"
              value={form.password}
              onChange={handleChange}
              error={fieldErrors.password}
              helperText="Include uppercase, lowercase, and a number."
              required
            />

            <Input
              label="Confirm password"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              placeholder="Repeat password"
              value={form.confirmPassword}
              onChange={handleChange}
              error={fieldErrors.confirmPassword}
              required
            />
          </div>

          <Button type="submit" variant="accent" size="lg" fullWidth disabled={submitting}>
            {submitting ? (
              <Loading label="Submitting registration..." size="sm" />
            ) : (
              'Submit Organization Registration'
            )}
          </Button>
        </form>

        <div className="sq-auth__footer">
          <p>
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
