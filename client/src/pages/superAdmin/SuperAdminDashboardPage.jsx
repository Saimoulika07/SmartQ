import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  GitBranch,
  Layers,
  Users,
  XCircle,
  ArrowRight,
} from 'lucide-react';
import { Alert, Button, Loading, StatusBadge } from '../../components/index.js';
import { useSocketEvent } from '../../context/SocketContext.jsx';
import { superAdminService } from '../../services/superAdminService.js';

export function SuperAdminDashboardPage() {
  const [state, setState] = useState({ loading: true, data: null, error: '' });

  const loadDashboard = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: '' }));
    try {
      const data = await superAdminService.getDashboard();
      setState({ loading: false, data, error: '' });
    } catch (error) {
      setState({
        loading: false,
        data: null,
        error: error.message || 'Unable to load Administrator dashboard.',
      });
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useSocketEvent('dashboard:updated', () => loadDashboard());

  if (state.loading) {
    return <Loading label="Loading platform dashboard..." size="lg" fullPage />;
  }

  if (state.error) {
    return (
      <div className="sq-panel card">
        <Alert variant="error">{state.error}</Alert>
        <div>
          <Button variant="secondary" size="sm" onClick={loadDashboard}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const orgs = state.data?.organizations || {};
  const platform = state.data?.platform || {};
  const pending = state.data?.recentPendingOrganizations || [];

  return (
    <>
      <div className="sq-page-head">
        <div>
          <h1 className="sq-page-head__title">Administrator Dashboard</h1>
          <p className="sq-page-head__subtitle">
            Live organization approval overview and platform-level totals.
          </p>
        </div>
        <Link to="/super-admin/pending">
          <Button variant="primary" size="sm">
            Review Pending ({orgs.pending_approval ?? 0})
          </Button>
        </Link>
      </div>

      <section className="sq-stats-grid" aria-label="Organization status counts">
        <div className="card sq-stat-card">
          <span className="sq-stat-card__label">
            <Building2 size={14} aria-hidden="true" />
            Total Organizations
          </span>
          <span className="sq-stat-card__value">{orgs.total ?? 0}</span>
        </div>
        <div className="card sq-stat-card">
          <span className="sq-stat-card__label">
            <Clock size={14} aria-hidden="true" />
            Pending Approval
          </span>
          <span className="sq-stat-card__value">{orgs.pending_approval ?? 0}</span>
        </div>
        <div className="card sq-stat-card">
          <span className="sq-stat-card__label">
            <CheckCircle2 size={14} aria-hidden="true" />
            Approved
          </span>
          <span className="sq-stat-card__value">{orgs.approved ?? 0}</span>
        </div>
        <div className="card sq-stat-card">
          <span className="sq-stat-card__label">
            <XCircle size={14} aria-hidden="true" />
            Rejected
          </span>
          <span className="sq-stat-card__value">{orgs.rejected ?? 0}</span>
        </div>
        <div className="card sq-stat-card">
          <span className="sq-stat-card__label">
            <Ban size={14} aria-hidden="true" />
            Suspended
          </span>
          <span className="sq-stat-card__value">{orgs.suspended ?? 0}</span>
        </div>
      </section>

      <section className="sq-stats-grid" aria-label="Platform resource counts">
        <div className="card sq-stat-card">
          <span className="sq-stat-card__label">
            <GitBranch size={14} aria-hidden="true" />
            Branches
          </span>
          <span className="sq-stat-card__value">{platform.totalBranches ?? 0}</span>
        </div>
        <div className="card sq-stat-card">
          <span className="sq-stat-card__label">
            <Layers size={14} aria-hidden="true" />
            Departments
          </span>
          <span className="sq-stat-card__value">{platform.totalDepartments ?? 0}</span>
        </div>
        <div className="card sq-stat-card">
          <span className="sq-stat-card__label">
            <Building2 size={14} aria-hidden="true" />
            Services
          </span>
          <span className="sq-stat-card__value">{platform.totalServices ?? 0}</span>
        </div>
        <div className="card sq-stat-card">
          <span className="sq-stat-card__label">
            <Users size={14} aria-hidden="true" />
            Staff Accounts
          </span>
          <span className="sq-stat-card__value">{platform.totalStaff ?? 0}</span>
        </div>
      </section>

      <section className="card">
        <div className="sq-panel" style={{ paddingBottom: 0 }}>
          <div className="sq-page-head">
            <div>
              <h2 style={{ fontSize: 'var(--text-lg)' }}>Pending Approval Queue</h2>
              <p className="sq-page-head__subtitle">
                Most recent organizations awaiting review.
              </p>
            </div>
            <Link to="/super-admin/organizations">
              <Button variant="ghost" size="sm">
                View All
                <ArrowRight size={14} aria-hidden="true" />
              </Button>
            </Link>
          </div>
        </div>

        {pending.length === 0 ? (
          <div className="sq-empty">
            <CheckCircle2 size={28} aria-hidden="true" />
            <p className="sq-empty__title">No pending approvals</p>
            <p>All organization registrations have been reviewed.</p>
          </div>
        ) : (
          <div className="sq-table-wrap">
            <table className="sq-table">
              <thead>
                <tr>
                  <th>Organization</th>
                  <th>Admin Contact</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {pending.map((org) => (
                  <tr key={org._id}>
                    <td>
                      <div className="sq-table__primary">{org.name}</div>
                      <div className="sq-table__sub">{org.contactEmail}</div>
                    </td>
                    <td>
                      <div>{org.adminUser?.name || '—'}</div>
                      <div className="sq-table__sub">{org.contactPhone}</div>
                    </td>
                    <td>{new Date(org.createdAt).toLocaleDateString()}</td>
                    <td>
                      <StatusBadge status={org.status} />
                    </td>
                    <td>
                      <div className="sq-table__actions">
                        <Link to={`/super-admin/organizations/${org._id}`}>
                          <Button variant="secondary" size="sm">
                            Review
                          </Button>
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
