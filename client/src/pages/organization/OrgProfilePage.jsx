import { useEffect, useState } from 'react';
import { Alert, Loading, StatusBadge } from '../../components/index.js';
import { organizationService } from '../../services/organizationService.js';

export function OrgProfilePage() {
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
          setState({ loading: false, org: null, error: error.message || 'Could not load organization profile.' });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  if (state.loading) return <Loading label="Loading organization profile..." fullPage />;
  if (state.error) return <Alert variant="error">{state.error}</Alert>;

  const org = state.org;

  return (
    <>
      <div className="sq-page-head">
        <div>
          <h1 className="sq-page-head__title">{org.name}</h1>
          <p className="sq-page-head__subtitle">Organization registration and approval details.</p>
        </div>
        <StatusBadge status={org.status} />
      </div>

      <section className="card sq-panel">
        <dl className="sq-detail-grid">
          <div className="sq-detail-item">
            <dt>Organization Name</dt>
            <dd>{org.name}</dd>
          </div>
          <div className="sq-detail-item">
            <dt>Slug</dt>
            <dd><code>{org.slug || '—'}</code></dd>
          </div>
          <div className="sq-detail-item">
            <dt>Contact Email</dt>
            <dd>{org.contactEmail}</dd>
          </div>
          <div className="sq-detail-item">
            <dt>Contact Phone</dt>
            <dd>{org.contactPhone}</dd>
          </div>
          <div className="sq-detail-item">
            <dt>Primary Admin</dt>
            <dd>{org.adminUser?.name || '—'} ({org.adminUser?.email || '—'})</dd>
          </div>
          <div className="sq-detail-item">
            <dt>Registered On</dt>
            <dd>{new Date(org.createdAt).toLocaleString()}</dd>
          </div>
          <div className="sq-detail-item">
            <dt>Approved On</dt>
            <dd>{org.approvedAt ? new Date(org.approvedAt).toLocaleString() : '—'}</dd>
          </div>
          <div className="sq-detail-item">
            <dt>Active State</dt>
            <dd><StatusBadge status={org.isActive} /></dd>
          </div>
        </dl>
      </section>
    </>
  );
}
