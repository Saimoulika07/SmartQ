import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import {
  Alert,
  Button,
  ConfirmDialog,
  Loading,
  Modal,
  StatusBadge,
} from '../../components/index.js';
import { superAdminService } from '../../services/superAdminService.js';

export function SuperAdminOrganizationDetailPage() {
  const { id } = useParams();
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const [feedback, setFeedback] = useState({ type: '', message: '' });
  const [actionType, setActionType] = useState(null);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadDetails = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: '' }));
    try {
      const data = await superAdminService.getOrganization(id);
      setState({ loading: false, data, error: '' });
    } catch (error) {
      setState({
        loading: false,
        data: null,
        error: error.message || 'Could not load organization details.',
      });
    }
  }, [id]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  const closeAction = () => {
    if (busy) return;
    setActionType(null);
    setReason('');
    setActionError('');
  };

  const handleConfirmAction = async () => {
    if (!actionType) return;
    if (actionType === 'reject' && reason.trim().length < 5) {
      setActionError('Rejection reason is required (at least 5 characters).');
      return;
    }

    setBusy(true);
    setActionError('');
    setFeedback({ type: '', message: '' });
    try {
      let updated;
      if (actionType === 'approve') {
        updated = await superAdminService.approveOrganization(id, reason.trim());
      } else if (actionType === 'reject') {
        updated = await superAdminService.rejectOrganization(id, reason.trim());
      } else if (actionType === 'suspend') {
        updated = await superAdminService.suspendOrganization(id, reason.trim());
      } else if (actionType === 'reactivate') {
        updated = await superAdminService.reactivateOrganization(id, reason.trim());
      }
      setState({ loading: false, data: updated, error: '' });
      setFeedback({ type: 'success', message: `Organization status updated to ${updated.organization.status.replace('_', ' ')}.` });
      closeAction();
    } catch (error) {
      setActionError(error.message || 'Failed to update organization status.');
    } finally {
      setBusy(false);
    }
  };

  if (state.loading) {
    return <Loading label="Loading organization details..." size="lg" fullPage />;
  }

  if (state.error) {
    return (
      <div className="card sq-panel">
        <Alert variant="error">{state.error}</Alert>
        <div>
          <Link to="/super-admin/organizations">
            <Button variant="secondary" size="sm">
              <ArrowLeft size={14} aria-hidden="true" />
              Back to Organizations
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const { organization: org, metrics } = state.data;

  return (
    <>
      <div>
        <Link to="/super-admin/organizations" className="sq-auth__link" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 'var(--space-3)' }}>
          <ArrowLeft size={14} aria-hidden="true" />
          Back to Organizations
        </Link>
        <div className="sq-page-head">
          <div>
            <h1 className="sq-page-head__title">{org.name}</h1>
            <p className="sq-page-head__subtitle">{org.contactEmail} &middot; {org.contactPhone}</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            <StatusBadge status={org.status} />
            {org.status === 'pending_approval' && (
              <>
                <Button variant="accent" size="sm" onClick={() => setActionType('approve')}>
                  Approve
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setActionType('reject')}>
                  Reject
                </Button>
              </>
            )}
            {org.status === 'approved' && (
              <Button variant="secondary" size="sm" onClick={() => setActionType('suspend')}>
                Suspend
              </Button>
            )}
            {org.status === 'suspended' && (
              <Button variant="primary" size="sm" onClick={() => setActionType('reactivate')}>
                Reactivate
              </Button>
            )}
          </div>
        </div>
      </div>

      {feedback.message && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      {org.rejectionReason && (
        <Alert variant="error" title="Rejection reason">
          {org.rejectionReason}
        </Alert>
      )}
      {org.suspensionReason && (
        <Alert variant="error" title="Suspension reason">
          {org.suspensionReason}
        </Alert>
      )}

      <section className="sq-stats-grid" aria-label="Organization metrics">
        <div className="card sq-stat-card">
          <span className="sq-stat-card__label">Branches</span>
          <span className="sq-stat-card__value">{metrics?.branches ?? 0}</span>
        </div>
        <div className="card sq-stat-card">
          <span className="sq-stat-card__label">Departments</span>
          <span className="sq-stat-card__value">{metrics?.departments ?? 0}</span>
        </div>
        <div className="card sq-stat-card">
          <span className="sq-stat-card__label">Services</span>
          <span className="sq-stat-card__value">{metrics?.services ?? 0}</span>
        </div>
        <div className="card sq-stat-card">
          <span className="sq-stat-card__label">Staff</span>
          <span className="sq-stat-card__value">{metrics?.staff ?? 0}</span>
        </div>
      </section>

      <section className="card sq-panel">
        <h2 style={{ fontSize: 'var(--text-lg)' }}>Organization &amp; Admin Details</h2>
        <dl className="sq-detail-grid">
          <div className="sq-detail-item">
            <dt>Slug</dt>
            <dd><code>{org.slug || '—'}</code></dd>
          </div>
          <div className="sq-detail-item">
            <dt>Created</dt>
            <dd>{new Date(org.createdAt).toLocaleString()}</dd>
          </div>
          <div className="sq-detail-item">
            <dt>Admin Name</dt>
            <dd>{org.adminUser?.name || '—'}</dd>
          </div>
          <div className="sq-detail-item">
            <dt>Admin Email</dt>
            <dd>{org.adminUser?.email || '—'}</dd>
          </div>
          <div className="sq-detail-item">
            <dt>Approved By</dt>
            <dd>
              {org.approvedBy ? `${org.approvedBy.name} (${new Date(org.approvedAt).toLocaleString()})` : '—'}
            </dd>
          </div>
          <div className="sq-detail-item">
            <dt>Rejected By</dt>
            <dd>
              {org.rejectedBy ? `${org.rejectedBy.name} (${new Date(org.rejectedAt).toLocaleString()})` : '—'}
            </dd>
          </div>
        </dl>
      </section>

      <section className="card">
        <div className="sq-panel" style={{ paddingBottom: 0 }}>
          <h2 style={{ fontSize: 'var(--text-lg)' }}>Status Audit History</h2>
        </div>
        {!org.statusHistory || org.statusHistory.length === 0 ? (
          <div className="sq-empty">
            <p>No status history recorded.</p>
          </div>
        ) : (
          <div className="sq-table-wrap">
            <table className="sq-table">
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Changed By</th>
                  <th>Reason</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {[...org.statusHistory].reverse().map((entry, index) => (
                  <tr key={entry._id || index}>
                    <td><StatusBadge status={entry.status} /></td>
                    <td>{entry.changedBy?.name || 'System'}</td>
                    <td>{entry.reason || '—'}</td>
                    <td>{new Date(entry.changedAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {(actionType === 'approve' || actionType === 'reactivate') && (
        <ConfirmDialog
          isOpen
          onClose={closeAction}
          onConfirm={handleConfirmAction}
          loading={busy}
          title={actionType === 'approve' ? `Approve ${org.name}?` : `Reactivate ${org.name}?`}
          message={
            actionType === 'approve'
              ? 'This will unlock branch, department, service, and staff management for this organization.'
              : 'This will restore full organization management access.'
          }
          confirmLabel={actionType === 'approve' ? 'Approve' : 'Reactivate'}
          variant={actionType === 'approve' ? 'accent' : 'primary'}
        />
      )}

      {(actionType === 'reject' || actionType === 'suspend') && (
        <Modal
          isOpen
          onClose={closeAction}
          title={actionType === 'reject' ? `Reject ${org.name}` : `Suspend ${org.name}`}
          size="sm"
        >
          {actionError && (
            <div style={{ marginBottom: 'var(--space-4)' }}>
              <Alert variant="error">{actionError}</Alert>
            </div>
          )}
          <label className="sq-field__label" htmlFor="detail-reason" style={{ display: 'block', marginBottom: 'var(--space-2)' }}>
            Reason {actionType === 'reject' && <span className="sq-field__required">*</span>}
          </label>
          <textarea
            id="detail-reason"
            className="sq-textarea"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Enter reason..."
          />
          <div className="sq-modal-actions">
            <Button variant="secondary" size="sm" onClick={closeAction} disabled={busy}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleConfirmAction} disabled={busy}>
              {busy ? <Loading label="Saving..." size="sm" /> : 'Confirm'}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
