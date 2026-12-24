import { useCallback, useEffect, useState } from 'react';
import { GitBranch, Plus } from 'lucide-react';
import {
  Alert,
  Button,
  ConfirmDialog,
  Input,
  Loading,
  Modal,
  StatusBadge,
} from '../../components/index.js';
import { organizationService } from '../../services/organizationService.js';

const EMPTY_FORM = {
  name: '',
  branchCode: '',
  address: '',
  city: '',
  state: '',
  pincode: '',
  country: 'India',
  phone: '',
  email: '',
};

export function BranchesPage() {
  const [branches, setBranches] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [toggleTarget, setToggleTarget] = useState(null);
  const [toggling, setToggling] = useState(false);

  const loadBranches = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await organizationService.listBranches({
        page,
        limit: 10,
        search: search.trim() || undefined,
      });
      setBranches(data.items);
      setPagination(data.pagination);
    } catch (err) {
      setError(err.message || 'Failed to load branches.');
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    loadBranches();
  }, [loadBranches]);

  const openCreate = () => {
    setEditingBranch(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (branch) => {
    setEditingBranch(branch);
    setForm({
      name: branch.name || '',
      branchCode: branch.branchCode || '',
      address: branch.address || '',
      city: branch.city || '',
      state: branch.state || '',
      pincode: branch.pincode || '',
      country: branch.country || 'India',
      phone: branch.phone || '',
      email: branch.email || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setFormError('');
    setFeedback({ type: '', message: '' });

    try {
      if (editingBranch) {
        await organizationService.updateBranch(editingBranch._id, form);
        setFeedback({ type: 'success', message: 'Branch updated successfully.' });
      } else {
        await organizationService.createBranch(form);
        setFeedback({ type: 'success', message: 'Branch created successfully.' });
      }
      setModalOpen(false);
      loadBranches();
    } catch (err) {
      setFormError(err.message || 'Could not save branch.');
    } finally {
      setSaving(false);
    }
  };

  const confirmToggle = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    setFeedback({ type: '', message: '' });
    try {
      const nextStatus = !toggleTarget.isActive;
      await organizationService.setBranchStatus(toggleTarget._id, nextStatus);
      setFeedback({
        type: 'success',
        message: `${toggleTarget.name} is now ${nextStatus ? 'active' : 'inactive'}.`,
      });
      setToggleTarget(null);
      loadBranches();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Could not update branch status.' });
    } finally {
      setToggling(false);
    }
  };

  return (
    <>
      <div className="sq-page-head">
        <div>
          <h1 className="sq-page-head__title">Branches</h1>
          <p className="sq-page-head__subtitle">Create and manage physical locations for your organization.</p>
        </div>
        <Button variant="primary" size="sm" onClick={openCreate}>
          <Plus size={15} aria-hidden="true" />
          Add Branch
        </Button>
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
              loadBranches();
            }}
          >
            <div className="sq-toolbar__search">
              <Input
                label="Search branches"
                placeholder="Search by name, code, or city..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Button type="submit" variant="secondary" size="md">
              Search
            </Button>
          </form>
        </div>

        {loading ? (
          <Loading label="Loading branches..." fullPage />
        ) : branches.length === 0 ? (
          <div className="sq-empty">
            <GitBranch size={28} aria-hidden="true" />
            <p className="sq-empty__title">No branches yet</p>
            <p>Add your first branch to start setting up departments and services.</p>
            <Button variant="primary" size="sm" onClick={openCreate}>
              Create Branch
            </Button>
          </div>
        ) : (
          <>
            <div className="sq-table-wrap">
              <table className="sq-table">
                <thead>
                  <tr>
                    <th>Branch</th>
                    <th>Location</th>
                    <th>Contact</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {branches.map((branch) => (
                    <tr key={branch._id}>
                      <td>
                        <div className="sq-table__primary">{branch.name}</div>
                        <div className="sq-table__sub"><code>{branch.branchCode}</code></div>
                      </td>
                      <td>
                        <div>{branch.city}, {branch.state}</div>
                        <div className="sq-table__sub">{branch.pincode}, {branch.country}</div>
                      </td>
                      <td>
                        <div>{branch.phone}</div>
                        <div className="sq-table__sub">{branch.email}</div>
                      </td>
                      <td><StatusBadge status={branch.isActive} /></td>
                      <td>
                        <div className="sq-table__actions">
                          <Button variant="ghost" size="sm" onClick={() => openEdit(branch)}>
                            Edit
                          </Button>
                          <Button variant="secondary" size="sm" onClick={() => setToggleTarget(branch)}>
                            {branch.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="sq-pagination">
              <span>Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)</span>
              <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <Button variant="secondary" size="sm" disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)}>
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={saving ? undefined : () => setModalOpen(false)}
        title={editingBranch ? 'Edit Branch' : 'Add Branch'}
        subtitle="Branch codes must be unique within your organization."
        size="md"
      >
        {formError && (
          <div style={{ marginBottom: 'var(--space-4)' }}>
            <Alert variant="error">{formError}</Alert>
          </div>
        )}
        <form onSubmit={handleSubmit}>
          <div className="sq-form-grid">
            <Input
              label="Branch name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
            />
            <Input
              label="Branch code"
              placeholder="MAIN-01"
              value={form.branchCode}
              onChange={(e) => setForm((f) => ({ ...f, branchCode: e.target.value.toUpperCase() }))}
              required
            />
            <div className="sq-form-grid__full">
              <Input
                label="Street address"
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                required
              />
            </div>
            <Input
              label="City"
              value={form.city}
              onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
              required
            />
            <Input
              label="State"
              value={form.state}
              onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
              required
            />
            <Input
              label="Pincode"
              value={form.pincode}
              onChange={(e) => setForm((f) => ({ ...f, pincode: e.target.value }))}
              required
            />
            <Input
              label="Country"
              value={form.country}
              onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))}
              required
            />
            <Input
              label="Phone"
              type="tel"
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              required
            />
            <Input
              label="Email"
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              required
            />
          </div>
          <div className="sq-modal-actions">
            <Button variant="secondary" size="sm" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={saving}>
              {saving ? <Loading label="Saving..." size="sm" /> : editingBranch ? 'Save Changes' : 'Create Branch'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={confirmToggle}
        loading={toggling}
        title={toggleTarget?.isActive ? `Deactivate ${toggleTarget.name}?` : `Activate ${toggleTarget?.name}?`}
        message={
          toggleTarget?.isActive
            ? 'Deactivating this branch marks it inactive without deleting historical data.'
            : 'Activating this branch makes it available again across your organization.'
        }
        confirmLabel={toggleTarget?.isActive ? 'Deactivate' : 'Activate'}
      />
    </>
  );
}
