import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, GitBranch, Layers, Users, ArrowRight } from 'lucide-react';
import { Alert, Button, Loading } from '../../components/index.js';
import { useSocketEvent } from '../../context/SocketContext.jsx';
import { organizationService } from '../../services/organizationService.js';

export function OrgDashboardPage() {
  const [state, setState] = useState({ loading: true, data: null, error: '' });

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: '' }));
    try {
      const data = await organizationService.getDashboard();
      setState({ loading: false, data, error: '' });
    } catch (error) {
      setState({ loading: false, data: null, error: error.message || 'Failed to load dashboard.' });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useSocketEvent('dashboard:updated', () => load());

  if (state.loading) {
    return <Loading label="Loading organization dashboard..." size="lg" fullPage />;
  }

  if (state.error) {
    return (
      <div className="card sq-panel">
        <Alert variant="error">{state.error}</Alert>
        <div>
          <Button variant="secondary" size="sm" onClick={load}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const stats = state.data || {};
  const cards = [
    {
      label: 'Branches',
      icon: GitBranch,
      total: stats.branches?.total ?? 0,
      active: stats.branches?.active ?? 0,
      to: '/organization/branches',
    },
    {
      label: 'Departments',
      icon: Layers,
      total: stats.departments?.total ?? 0,
      active: stats.departments?.active ?? 0,
      to: '/organization/departments',
    },
    {
      label: 'Services',
      icon: Briefcase,
      total: stats.services?.total ?? 0,
      active: stats.services?.active ?? 0,
      to: '/organization/services',
    },
    {
      label: 'Staff Members',
      icon: Users,
      total: stats.staff?.total ?? 0,
      active: stats.staff?.active ?? 0,
      to: '/organization/staff',
    },
  ];

  return (
    <>
      <div className="sq-page-head">
        <div>
          <h1 className="sq-page-head__title">Organization Dashboard</h1>
          <p className="sq-page-head__subtitle">
            Manage branches, departments, services, and staff for your organization.
          </p>
        </div>
      </div>

      <section className="sq-stats-grid" aria-label="Organization statistics">
        {cards.map(({ label, icon: Icon, total, active, to }) => (
          <Link key={label} to={to} className="card sq-stat-card" style={{ color: 'inherit' }}>
            <span className="sq-stat-card__label">
              <Icon size={14} aria-hidden="true" />
              {label}
            </span>
            <span className="sq-stat-card__value">{total}</span>
            <span className="sq-stat-card__meta">
              {active} active &middot; Manage <ArrowRight size={12} style={{ display: 'inline', verticalAlign: 'middle' }} aria-hidden="true" />
            </span>
          </Link>
        ))}
      </section>

      <section className="card sq-panel">
        <h2 style={{ fontSize: 'var(--text-lg)' }}>Recommended Setup Order</h2>
        <p className="sq-page-head__subtitle">
          1. Add physical <strong>Branches</strong> &rarr; 2. Create <strong>Departments</strong> under each branch &rarr; 3. Define <strong>Services</strong> with durations &rarr; 4. Add <strong>Staff</strong> accounts and assign them to authorized branches and departments.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
          <Link to="/organization/branches">
            <Button variant="primary" size="sm">Manage Branches</Button>
          </Link>
          <Link to="/organization/departments">
            <Button variant="secondary" size="sm">Manage Departments</Button>
          </Link>
          <Link to="/organization/services">
            <Button variant="secondary" size="sm">Manage Services</Button>
          </Link>
          <Link to="/organization/staff">
            <Button variant="secondary" size="sm">Manage Staff</Button>
          </Link>
        </div>
      </section>
    </>
  );
}
