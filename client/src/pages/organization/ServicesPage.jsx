import { useCallback, useEffect, useMemo, useState } from 'react';
import { Briefcase, Plus } from 'lucide-react';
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
  branch: '',
  department: '',
  name: '',
  serviceCode: '',
  description: '',
  estimatedDuration: '15',
  bufferTime: '0',
  price: '',
};

export function ServicesPage() {
  const [services, setServices] = useState([]);
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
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
      const [serviceData, branchData, deptData] = await Promise.all([
        organizationService.listServices({ limit: 50 }),
        organizationService.listBranches({ limit: 100 }),
        organizationService.listDepartments({ limit: 100 }),
      ]);
      setServices(serviceData.items);
      setBranches(branchData.items);
      setDepartments(deptData.items);
    } catch (err) {
      setError(err.message || 'Failed to load services.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredDepartments = useMemo(() => {
    if (!form.branch) return [];
    return departments.filter((d) => (d.branch?._id || d.branch) === form.branch);
  }, [departments, form.branch]);

  const openCreate = () => {
    const defaultBranch = branches[0]?._id || '';
    const defaultDept =
      departments.find((d) => (d.branch?._id || d.branch) === defaultBranch)?._id || '';
    setEditing(null);
    setForm({ ...EMPTY_FORM, branch: defaultBranch, department: defaultDept });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (svc) => {
    setEditing(svc);
    setForm({
      branch: svc.branch?._id || svc.branch || '',
      department: svc.department?._id || svc.department || '',
      name: svc.name || '',
      serviceCode: svc.serviceCode || '',
      description: svc.description || '',
      estimatedDuration: String(svc.estimatedDuration ?? 15),
      bufferTime: String(svc.bufferTime ?? 0),
      price: svc.price !== null && svc.price !== undefined ? String(svc.price) : '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleBranchChange = (branchId) => {
    const firstDept = departments.find((d) => (d.branch?._id || d.branch) === branchId)?._id || '';
    setForm((f) => ({ ...f, branch: branchId, department: firstDept }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setFormError('');
    setFeedback({ type: '', message: '' });

    const payload = {
      ...form,
      estimatedDuration: Number(form.estimatedDuration),
      bufferTime: form.bufferTime === '' ? 0 : Number(form.bufferTime),
      price: form.price === '' ? null : Number(form.price),
    };

    try {
      if (editing) {
        await organizationService.updateService(editing._id, payload);
        setFeedback({ type: 'success', message: 'Service updated successfully.' });
      } else {
        await organizationService.createService(payload);
        setFeedback({ type: 'success', message: 'Service created successfully.' });
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      setFormError(err.message || 'Could not save service.');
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
      await organizationService.setServiceStatus(toggleTarget._id, nextStatus);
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
          <h1 className="sq-page-head__title">Services</h1>
          <p className="sq-page-head__subtitle">Define services offered under each branch and department.</p>
        </div>
        <Button
          variant="primary"
          size="sm"
          onClick={openCreate}
          disabled={branches.length === 0 || departments.length === 0}
        >
          <Plus size={15} aria-hidden="true" />
          Add Service
        </Button>
      </div>

      {departments.length === 0 && !loading && (
        <Alert variant="info">Create at least one branch and department before adding services.</Alert>
      )}
      {feedback.message && <Alert variant={feedback.type}>{feedback.message}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}

      <div className="card">
        {loading ? (
          <Loading label="Loading services..." fullPage />
        ) : services.length === 0 ? (
          <div className="sq-empty">
            <Briefcase size={28} aria-hidden="true" />
            <p className="sq-empty__title">No services yet</p>
            <p>Add services with estimated durations and optional pricing.</p>
          </div>
        ) : (
          <div className="sq-table-wrap">
            <table className="sq-table">
              <thead>
                <tr>
                  <th>Service</th>
                  <th>Branch / Department</th>
                  <th>Duration</th>
                  <th>Price</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {services.map((svc) => (
                  <tr key={svc._id}>
                    <td>
                      <div className="sq-table__primary">{svc.name}</div>
                      <div className="sq-table__sub"><code>{svc.serviceCode}</code></div>
                    </td>
                    <td>
                      <div>{svc.branch?.name || '—'}</div>
                      <div className="sq-table__sub">{svc.department?.name || '—'}</div>
                    </td>
                    <td>
                      <div>{svc.estimatedDuration} min</div>
                      <div className="sq-table__sub">+{svc.bufferTime ?? 0} min buffer</div>
                    </td>
                    <td>{svc.price !== null && svc.price !== undefined ? svc.price.toFixed(2) : '—'}</td>
                    <td><StatusBadge status={svc.isActive} /></td>
                    <td>
                      <div className="sq-table__actions">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(svc)}>
                          Edit
                        </Button>
                        <Button variant="secondary" size="sm" onClick={() => setToggleTarget(svc)}>
                          {svc.isActive ? 'Deactivate' : 'Activate'}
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
        title={editing ? 'Edit Service' : 'Add Service'}
        subtitle="Department must belong to the selected branch."
        size="md"
      >
        {formError && (
          <div style={{ marginBottom: 'var(--space-4)' }}>
            <Alert variant="error">{formError}</Alert>
          </div>
        )}
        <form onSubmit={handleSubmit}>
          <div className="sq-form-grid">
            <div>
              <label className="sq-field__label" htmlFor="svc-branch" style={{ display: 'block', marginBottom: 'var(--space-2)' }}>
                Branch <span className="sq-field__required">*</span>
              </label>
              <select
                id="svc-branch"
                className="sq-select"
                value={form.branch}
                onChange={(e) => handleBranchChange(e.target.value)}
                required
              >
                <option value="">Select branch...</option>
                {branches.map((b) => (
                  <option key={b._id} value={b._id}>{b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="sq-field__label" htmlFor="svc-dept" style={{ display: 'block', marginBottom: 'var(--space-2)' }}>
                Department <span className="sq-field__required">*</span>
              </label>
              <select
                id="svc-dept"
                className="sq-select"
                value={form.department}
                onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                required
              >
                <option value="">Select department...</option>
                {filteredDepartments.map((d) => (
                  <option key={d._id} value={d._id}>{d.name}</option>
                ))}
              </select>
            </div>
            <Input
              label="Service name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
            />
            <Input
              label="Service code"
              placeholder="GEN-CONS"
              value={form.serviceCode}
              onChange={(e) => setForm((f) => ({ ...f, serviceCode: e.target.value.toUpperCase() }))}
              required
            />
            <Input
              label="Estimated duration (min)"
              type="number"
              min="1"
              max="480"
              value={form.estimatedDuration}
              onChange={(e) => setForm((f) => ({ ...f, estimatedDuration: e.target.value }))}
              required
            />
            <Input
              label="Buffer time (min)"
              type="number"
              min="0"
              max="120"
              value={form.bufferTime}
              onChange={(e) => setForm((f) => ({ ...f, bufferTime: e.target.value }))}
            />
            <div className="sq-form-grid__full">
              <Input
                label="Price (optional)"
                type="number"
                min="0"
                step="0.01"
                placeholder="Leave blank if free or variable"
                value={form.price}
                onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
              />
            </div>
            <div className="sq-form-grid__full">
              <label className="sq-field__label" htmlFor="svc-desc" style={{ display: 'block', marginBottom: 'var(--space-2)' }}>
                Description
              </label>
              <textarea
                id="svc-desc"
                className="sq-textarea"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Optional description..."
              />
            </div>
          </div>
          <div className="sq-modal-actions">
            <Button variant="secondary" size="sm" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={saving}>
              {saving ? <Loading label="Saving..." size="sm" /> : editing ? 'Save Changes' : 'Create Service'}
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
        message="Toggle service availability within its department."
        confirmLabel={toggleTarget?.isActive ? 'Deactivate' : 'Activate'}
      />
    </>
  );
}
