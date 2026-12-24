import { useCallback, useEffect, useState } from 'react';
import { Layers, Plus } from 'lucide-react';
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

const EMPTY_FORM = { branch: '', name: '', departmentCode: '', description: '' };

export function DepartmentsPage() {
  const [departments, setDepartments] = useState([]);
  const [branches, setBranches] = useState([]);
  const [branchFilter, setBranchFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [toggleTarget, setToggleTarget] = useState(null);
  const [toggling, setToggling] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [deptData, branchData] = await Promise.all([
        organizationService.listDepartments({
          limit: 50,
          branchId: branchFilter || undefined,
        }),
        organizationService.listBranches({ limit: 100 }),
      ]);
      setDepartments(deptData.items);
      setBranches(branchData.items);
    } catch (err) {
      setError(err.message || 'Failed to load departments.');
    } finally {
      setLoading(false);
    }
  }, [branchFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, branch: branches[0]?._id || '' });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (dept) => {
    setEditing(dept);
    setForm({
      branch: dept.branch?._id || dept.branch || '',
      name: dept.name || '',
      departmentCode: dept.departmentCode || '',
      description: dept.description || '',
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
      if (editing) {
        await organizationService.updateDepartment(editing._id, form);
        setFeedback({ type: 'success', message: 'Department updated successfully.' });
      } else {
        await organizationService.createDepartment(form);
        setFeedback({ type: 'success', message: 'Department created successfully.' });
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      setFormError(err.message || 'Could not save department.');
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
      await organizationService.setDepartmentStatus(toggleTarget._id, nextStatus);
      setFeedback({
        type: 'success',
        message: `${toggleTarget.name} is now ${nextStatus ? 'active' : 'inactive'}.`,
      });
      setToggleTarget(null);
      loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Could not update status.' });
    } finally {
      setToggling(false);
    }
  };

  return (
    <>
      <div className="sq-page-head">
        <div>
          <h1 className="sq-page-head__title">Departments</h1>
          <p className="sq-page-head__subtitle">Organize departments inside each branch.</p>
        </div>
        <Button variant="primary" size="sm" onClick={openCreate} disabled={branches.length === 0}>
          <Plus size={15} aria-hidden="true" />
          Add Department
        </Button>
      </div>

      {branches.length === 0 && !loading && (
        <Alert variant="info">Create at least one branch before adding departments.</Alert>
      )}
      {feedback.message && <Alert variant={feedback.type}>{feedback.message}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}

      <div className="card">
        <div className="sq-panel" style={{ borderBottom: '1px solid var(--color-border)' }}>
          <div className="sq-toolbar">
            <div style={{ minWidth: 240 }}>
              <label className="sq-field__label" htmlFor="dept-branch-filter" style={{ display: 'block', marginBottom: 'var(--space-2)' }}>
                Filter by branch
              </label>
              <select
                id="dept-branch-filter"
                className="sq-select"
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
              >
                <option value="">All branches</option>
                {branches.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name} ({b.branchCode})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <Loading label="Loading departments..." fullPage />
        ) : departments.length === 0 ? (
          <div className="sq-empty">
            <Layers size={28} aria-hidden="true" />
            <p className="sq-empty__title">No departments found</p>
            <p>Add departments under your branches to organize services and staff.</p>
          </div>
        ) : (
          <div className="sq-table-wrap">
            <table className="sq-table">
              <thead>
                <tr>
                  <th>Department</th>
                  <th>Branch</th>
                  <th>Description</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {departments.map((dept) => (
                  <tr key={dept._id}>
                    <td>
                      <div className="sq-table__primary">{dept.name}</div>
                      <div className="sq-table__sub"><code>{dept.departmentCode}</code></div>
                    </td>
                    <td>
                      <div>{dept.branch?.name || '—'}</div>
                      <div className="sq-table__sub">{dept.branch?.branchCode || ''}</div>
                    </td>
                    <td style={{ maxWidth: 260, color: 'var(--color-text-secondary)' }}>
                      {dept.description || '—'}
                    </td>
                    <td><StatusBadge status={dept.isActive} /></td>
                    <td>
                      <div className="sq-table__actions">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(dept)}>
                          Edit
                        </Button>
                        <Button variant="secondary" size="sm" onClick={() => setToggleTarget(dept)}>
                          {dept.isActive ? 'Deactivate' : 'Activate'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={saving ? undefined : () => setModalOpen(false)}
        title={editing ? 'Edit Department' : 'Add Department'}
        size="md"
      >
        {formError && (
          <div style={{ marginBottom: 'var(--space-4)' }}>
            <Alert variant="error">{formError}</Alert>
          </div>
        )}
        <form onSubmit={handleSubmit}>
          <div className="sq-form-grid">
            <div className="sq-form-grid__full">
              <label className="sq-field__label" htmlFor="dept-branch" style={{ display: 'block', marginBottom: 'var(--space-2)' }}>
                Branch <span className="sq-field__required">*</span>
              </label>
              <select
                id="dept-branch"
                className="sq-select"
                value={form.branch}
                onChange={(e) => setForm((f) => ({ ...f, branch: e.target.value }))}
                required
              >
                <option value="">Select branch...</option>
                {branches.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name} ({b.branchCode})
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="Department name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
            />
            <Input
              label="Department code"
              placeholder="CARD-01"
              value={form.departmentCode}
              onChange={(e) => setForm((f) => ({ ...f, departmentCode: e.target.value.toUpperCase() }))}
              required
            />
            <div className="sq-form-grid__full">
              <label className="sq-field__label" htmlFor="dept-desc" style={{ display: 'block', marginBottom: 'var(--space-2)' }}>
                Description
              </label>
              <textarea
                id="dept-desc"
                className="sq-textarea"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Optional short description..."
              />
            </div>
          </div>
          <div className="sq-modal-actions">
            <Button variant="secondary" size="sm" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={saving}>
              {saving ? <Loading label="Saving..." size="sm" /> : editing ? 'Save Changes' : 'Create Department'}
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
            ? 'Deactivating this department marks it inactive without removing existing services.'
            : 'Activating this department restores it for active use.'
        }
        confirmLabel={toggleTarget?.isActive ? 'Deactivate' : 'Activate'}
      />
    </>
  );
}
