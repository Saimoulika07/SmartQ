import { Link } from 'react-router-dom';
import { ArrowLeft, KeyRound } from 'lucide-react';
import { Alert, Button } from '../../components/index.js';
import './AuthPages.css';

export function ForgotPasswordPage() {
  return (
    <div className="container sq-auth">
      <div className="card sq-auth__card">
        <div className="sq-auth__header">
          <div className="sq-auth__icon" aria-hidden="true">
            <KeyRound size={22} />
          </div>
          <h1 className="sq-auth__title">Password Reset</h1>
          <p className="sq-auth__subtitle">
            Online password recovery is not currently available. Please contact your organization
            administrator for assistance.
          </p>
        </div>

        <Alert variant="info" title="Need to update your password?">
          If you are already signed in, you can change your password anytime from your Account
          settings page.
        </Alert>

        <Link to="/login">
          <Button variant="secondary" size="md" fullWidth>
            <ArrowLeft size={16} aria-hidden="true" />
            Back to Sign In
          </Button>
        </Link>
      </div>
    </div>
  );
}
