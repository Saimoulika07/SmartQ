import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Mail, XCircle } from 'lucide-react';
import { Alert, Button, Input, Loading } from '../../components/index.js';
import { useAuth } from '../../hooks/useAuth.js';
import { authService } from '../../services/authService.js';
import './AuthPages.css';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const isPending = searchParams.get('pending') === '1';
  const emailParam = searchParams.get('email') || '';
  const { user, refreshUser } = useAuth();

  const [status, setStatus] = useState(token ? 'verifying' : isPending ? 'pending' : 'idle');
  const [message, setMessage] = useState('');
  const [resendEmail, setResendEmail] = useState(emailParam || user?.email || '');
  const [resending, setResending] = useState(false);
  const [resendFeedback, setResendFeedback] = useState({ type: '', message: '' });

  useEffect(() => {
    if (!resendEmail && (emailParam || user?.email)) {
      setResendEmail(emailParam || user?.email);
    }
  }, [emailParam, user?.email, resendEmail]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    authService
      .verifyEmail(token)
      .then(() => {
        if (!active) return;
        setStatus('success');
        setMessage('Your email address has been verified.');
        refreshUser();
      })
      .catch((err) => {
        if (!active) return;
        setStatus('error');
        setMessage(err.message || 'This verification link is invalid or has expired.');
      });
    return () => {
      active = false;
    };
  }, [token, refreshUser]);

  const handleResend = async (e) => {
    e.preventDefault();
    setResending(true);
    setResendFeedback({ type: '', message: '' });
    try {
      const res = await authService.resendVerification(resendEmail.trim());
      setResendFeedback({
        type: 'success',
        message:
          res?.message ||
          'If an unverified account exists for that email, a verification link has been sent.',
      });
    } catch (err) {
      setResendFeedback({
        type: 'error',
        message: err.message || 'Could not request a verification email.',
      });
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="container sq-auth">
      <div className="card sq-auth__card">
        <div className="sq-auth__header">
          <Mail size={28} color="var(--color-primary)" aria-hidden="true" />
          <h1 className="sq-auth__title">Email Verification</h1>
        </div>

        {status === 'verifying' && <Loading label="Verifying your email address..." />}

        {status === 'pending' && (
          <Alert variant="info" title="Verify your email address">
            Your account has been created for{' '}
            <strong>{emailParam || user?.email || 'your email'}</strong>. A verification
            notification has been queued. Please verify your email before joining queues,
            booking appointments, or accessing organization management features.
          </Alert>
        )}

        {status === 'success' && (
          <div style={{ display: 'grid', gap: 'var(--space-3)' }}>
            <Alert variant="success">
              <CheckCircle2 size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} aria-hidden="true" />
              {message}
            </Alert>
            <Link to={user ? '/account' : '/login'}>
              <Button variant="primary" fullWidth>
                {user ? 'Continue to My Account' : 'Proceed to Login'}
              </Button>
            </Link>
          </div>
        )}

        {status === 'error' && (
          <div style={{ display: 'grid', gap: 'var(--space-3)' }}>
            <Alert variant="error">
              <XCircle size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} aria-hidden="true" />
              {message}
            </Alert>
          </div>
        )}

        {status !== 'success' && (
          <form onSubmit={handleResend} style={{ display: 'grid', gap: 'var(--space-3)', marginTop: 'var(--space-3)' }}>
            {resendFeedback.message && (
              <Alert variant={resendFeedback.type}>{resendFeedback.message}</Alert>
            )}
            <Input
              label="Resend verification link"
              type="email"
              value={resendEmail}
              onChange={(e) => setResendEmail(e.target.value)}
              placeholder="Enter your account email"
              required
            />
            <Button type="submit" variant="primary" fullWidth disabled={resending}>
              {resending ? 'Sending...' : 'Resend Verification Email'}
            </Button>
            <Link to="/login" style={{ textAlign: 'center', fontSize: 'var(--text-sm)' }} className="sq-auth__link">
              Proceed to Login
            </Link>
          </form>
        )}
      </div>
    </div>
  );
}
