import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, Search } from 'lucide-react';
import {
  Alert,
  Button,
  ConfirmDialog,
  Input,
  Loading,
  Modal,
  StatusBadge,
} from '../../components/index.js';
import { superAdminService } from '../../services/superAdminService.js';

export function SuperAdminOrganizationsPage({ lockedStatus = '', pageTitle = 'Organizations' }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(lockedStatus);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({ items: [], pagination: { page: 1, total: 0, totalPages: 1 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const [actionDialog, setActionDialog] = useState(null); // { type, org }
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const effectiveStatus = lockedStatus || statusFilter;

  const loadOrganizations = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await superAdminService.listOrganizations({
        page,
        limit: 10,
        status: effectiveStatus || undefined,
        search: search.trim() || undefined,
      });
      setResult(data);
    } catch (err) {
      setError(err.message || 'Failed to load organizations.');
    } finally {
      setLoading(false);
    }
  }, [page, effectiveStatus, search]);

  useEffect(() => {
    loadOrganizations();
  }, [loadOrganizations]);

  useEffect(() => {
    setPage(1);
  }, [lockedStatus, statusFilter]);

  const closeDialog = () => {
    if (actionBusy) return;
    setActionDialog(null);
    setReason('');
    setActionError('');
  };

  const executeAction = async () => {
    if (!actionDialog) return;
    const { type, org } = actionDialog;

    if (type === 'reject' && reason.trim().length < 5) {
      setActionError('Please enter a rejection reason (at least 5 characters).');
      return;
    }

    setActionBusy(true);
    setActionError('');
    setFeedback({ type: '', message: '' });

    try {
      if (type === 'approve') {
        await superAdminService.approveOrganization(org._id, reason.trim());
        setFeedback({ type: 'success', message: `${org.name} has been approved.` });
      } else if (type === 'reject') {
        await superAdminService.rejectOrganization(org._id, reason.trim());
        setFeedback({ type: 'success', message: `${org.name} has been rejected.` });
      } else if (type === 'suspend') {
        await superAdminService.suspendOrganization(org._id, reason.trim());
        setFeedback({ type: 'success', message: `${org.name} has been suspended.` });
      } else if (type === 'reactivate') {
        await superAdminService.reactivateOrganization(org._id, reason.trim());
        setFeedback({ type: 'success', message: `${org.name} has been reactivated.` });
      }
      closeDialog();
      loadOrganizations();
    } catch (err) {
      setActionError(err.message || 'Action failed.');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <>
      <div className="sq-page-head">
        <div>
          <h1 className="sq-page-head__title">{pageTitle}</h1>
          <p className="sq-page-head__subtitle">
            {lockedStatus === 'pending_approval'
              ? 'Review newly registered organizations before granting platform access.'
              : 'Search, inspect, approve, reject, suspend, or reactivate organizations.'}
          </p>
        </div>
      </div>

      {feedback.message && <Alert variant={feedback.type}>{feedback.message}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}

      <div className="card">
        <div className="sq-panel" style={{ borderBottom: '1px solid var(--color-border)' }}>
          <form
            className="sq-toolbar"
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              loadOrganizations();
            }}
          >
            <div className="sq-toolbar__search">
              <Input
                label="Search organizations"
                placeholder="Search by name, email, or slug..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            {!lockedStatus && (
              <div style={{ minWidth: 190 }}>
                <label className="sq-field__label" htmlFor="org-status-filter" style={{ display: 'block', marginBottom: 'var(--space-2)' }}>
                  Status
                </label>
                <select
                  id="org-status-filter"
                  className="sq-select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="">All statuses</option>
                  <option value="pending_approval">Pending Approval</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
            )}

            <Button type="submit" variant="secondary" size="md">
              <Search size={15} aria-hidden="true" />
              Filter
            </Button>
          </form>
        </div>

        {loading ? (
          <Loading label="Loading organizations..." fullPage />
        ) : result.items.length === 0 ? (
          <div className="sq-empty">
            <Building2 size={28} aria-hidden="true" />
            <p className="sq-empty__title">No organizations found</p>
            <p>Try adjusting your search query or status filter.</p>
          </div>
        ) : (
          <>
            <div className="sq-table-wrap">
              <table className="sq-table">
                <thead>
                  <tr>
                    <th>Organization</th>
                    <th>Admin</th>
                    <th>Status</th>
                    <th>Registered</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {result.items.map((org) => (
                    <tr key={org._id}>
                      <td>
                        <div className="sq-table__primary">{org.name}</div>
                        <div className="sq-table__sub">{org.contactEmail}</div>
                      </td>
                      <td>
                        <div>{org.adminUser?.name || '—'}</div>
                        <div className="sq-table__sub">{org.contactPhone}</div>
                      </td>
                      <td>
                        <StatusBadge status={org.status} />
                      </td>
                      <td>{new Date(org.createdAt).toLocaleDateString()}</td>
                      <td>
                        <div className="sq-table__actions">
                          <Link to={`/super-admin/organizations/${org._id}`}>
                            <Button variant="ghost" size="sm">
                              Details
                            </Button>
                          </Link>
                          {org.status === 'pending_approval' && (
                            <>
                              <Button
                                variant="accent"
                                size="sm"
                                onClick={() => setActionDialog({ type: 'approve', org })}
                              >
                                Approve
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => setActionDialog({ type: 'reject', org })}
                              >
                                Reject
                              </Button>
                            </>
                          )}
                          {org.status === 'approved' && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setActionDialog({ type: 'suspend', org })}
                            >
                              Suspend
                            </Button>
                          )}
                          {org.status === 'suspended' && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => setActionDialog({ type: 'reactivate', org })}
                            >
                              Reactivate
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="sq-pagination">
              <span>
                Page {result.pagination.page} of {result.pagination.totalPages} ({result.pagination.total} total)
              </span>
              <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= result.pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </div>

      {actionDialog && (actionDialog.type === 'approve' || actionDialog.type === 'reactivate') && (
        <ConfirmDialog
          isOpen
          onClose={closeDialog}
          onConfirm={executeAction}
          loading={actionBusy}
          title={
            actionDialog.type === 'approve'
              ? `Approve ${actionDialog.org.name}?`
              : `Reactivate ${actionDialog.org.name}?`
          }
          message={
            actionDialog.type === 'approve'
              ? 'This grants the organization admin access to manage branches, departments, services, and staff.'
              : 'This restores access for the organization admin and marks the organization active again.'
          }
          confirmLabel={actionDialog.type === 'approve' ? 'Approve Organization' : 'Reactivate'}
          variant={actionDialog.type === 'approve' ? 'accent' : 'primary'}
        />
      )}

      {actionDialog && (actionDialog.type === 'reject' || actionDialog.type === 'suspend') && (
        <Modal
          isOpen
          onClose={closeDialog}
          title={
            actionDialog.type === 'reject'
              ? `Reject ${actionDialog.org.name}`
              : `Suspend ${actionDialog.org.name}`
          }
          subtitle={
            actionDialog.type === 'reject'
              ? 'A rejection reason is required and will be shown to the organization admin.'
              : 'Optionally record a reason for suspending this organization.'
          }
          size="sm"
        >
          {actionError && (
            <div style={{ marginBottom: 'var(--space-4)' }}>
              <Alert variant="error">{actionError}</Alert>
            </div>
          )}
          <label className="sq-field__label" htmlFor="org-action-reason" style={{ display: 'block', marginBottom: 'var(--space-2)' }}>
            Reason {actionDialog.type === 'reject' && <span className="sq-field__required">*</span>}
          </label>
          <textarea
            id="org-action-reason"
            className="sq-textarea"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={
              actionDialog.type === 'reject'
                ? 'Explain why this registration cannot be approved...'
                : 'Reason for suspension (optional)...'
            }
          />
          <div className="sq-modal-actions">
            <Button variant="secondary" size="sm" onClick={closeDialog} disabled={actionBusy}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={executeAction} disabled={actionBusy}>
              {actionBusy ? (
                <Loading label="Saving..." size="sm" />
              ) : actionDialog.type === 'reject' ? (
                'Confirm Rejection'
              ) : (
                'Confirm Suspension'
              )}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
