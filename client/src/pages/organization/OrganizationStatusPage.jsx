import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Ban, Clock, XCircle, ArrowRight } from 'lucide-react';
import { Alert, Button, Loading, StatusBadge } from '../../components/index.js';
import { organizationService } from '../../services/organizationService.js';

export function OrganizationStatusPage() {
  const [state, setState] = useState({ loading: true, org: null, error: '' });

  useEffect(() => {
    let active = true;
    organizationService
      .getOwnOrganization()
      .then((org) => {
        if (active) setState({ loading: false, org, error: '' });
      })
      .catch((error) => {
        if (active) {
          setState({
            loading: false,
            org: null,
            error: error.message || 'Unable to check organization status.',
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  if (state.loading) {
    return (
      <div className="container">
        <Loading label="Checking organization status..." size="lg" fullPage />
      </div>
    );
  }

  if (state.error) {
    return (
      <div className="container" style={{ maxWidth: 620 }}>
        <div className="card sq-panel">
          <Alert variant="error">{state.error}</Alert>
        </div>
      </div>
    );
  }

  const org = state.org;
  if (org?.status === 'approved' && org?.isActive) {
    return <Navigate to="/organization" replace />;
  }

  const isPending = org?.status === 'pending_approval';
  const isRejected = org?.status === 'rejected';
  const Icon = isPending ? Clock : isRejected ? XCircle : Ban;
  const iconBg = isPending ? 'var(--color-warning-bg)' : 'var(--color-danger-bg)';
  const iconColor = isPending ? 'var(--color-warning)' : 'var(--color-danger)';

  return (
    <div className="container" style={{ maxWidth: 640 }}>
      <div className="card sq-panel" style={{ alignItems: 'center', textAlign: 'center', padding: 'var(--space-10) var(--space-8)' }}>
        <div
          style={{
            width: 60,
            height: 60,
            borderRadius: 'var(--radius-lg)',
            backgroundColor: iconBg,
            color: iconColor,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
          aria-hidden="true"
        >
          <Icon size={28} strokeWidth={1.75} />
        </div>

        <StatusBadge status={org?.status} />

        <h1 style={{ fontSize: 'var(--text-2xl)' }}>
          {isPending && 'Organization Pending Approval'}
          {isRejected && 'Organization Registration Rejected'}
          {!isPending && !isRejected && 'Organization Suspended'}
        </h1>

        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)', maxWidth: 460 }}>
          {isPending && (
            <>
              <strong>{org?.name}</strong> has been submitted for review by a SmartQ Administrator.
              Branch, department, service, and staff management will unlock automatically once approved.
            </>
          )}
          {isRejected && (
            <>
              Your registration for <strong>{org?.name}</strong> was not approved. Organization
              management features are unavailable.
            </>
          )}
          {!isPending && !isRejected && (
            <>
              <strong>{org?.name}</strong> is currently suspended by a SmartQ Administrator. Management
              operations are temporarily restricted.
            </>
          )}
        </p>

        {isRejected && org?.rejectionReason && (
          <div style={{ width: '100%', textAlign: 'left' }}>
            <Alert variant="error" title="Reason provided by Administrator">
              {org.rejectionReason}
            </Alert>
          </div>
        )}

        {!isPending && !isRejected && org?.suspensionReason && (
          <div style={{ width: '100%', textAlign: 'left' }}>
            <Alert variant="error" title="Suspension reason">
              {org.suspensionReason}
            </Alert>
          </div>
        )}

        <div style={{ display: 'flex', gap: 'var(--space-3)', marginTop: 'var(--space-2)' }}>
          <Link to="/account">
            <Button variant="secondary" size="md">
              Account Settings
            </Button>
          </Link>
          <Link to="/">
            <Button variant="ghost" size="md">
              Home
              <ArrowRight size={15} aria-hidden="true" />
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
