import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Check, Plus, RefreshCw, Users } from 'lucide-react';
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
  email: '',
  phone: '',
  assignedBranches: [],
  assignedDepartments: [],
};

export function StaffPage() {
  const [staffList, setStaffList] = useState([]);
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

  // One-time temporary password reveal modal (never persisted in frontend storage)
  const [createdCredentials, setCreatedCredentials] = useState(null);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  const [toggleTarget, setToggleTarget] = useState(null);
  const [toggling, setToggling] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [staffData, branchData, deptData] = await Promise.all([
        organizationService.listStaff({ limit: 50 }),
        organizationService.listBranches({ limit: 100 }),
        organizationService.listDepartments({ limit: 100 }),
      ]);
      setStaffList(staffData.items);
      setBranches(branchData.items);
      setDepartments(deptData.items);
    } catch (err) {
      setError(err.message || 'Failed to load staff.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const availableDepartments = useMemo(() => {
    const selectedSet = new Set(form.assignedBranches);
    return departments.filter((d) => selectedSet.has(d.branch?._id || d.branch));
  }, [departments, form.assignedBranches]);

  const toggleBranch = (branchId) => {
    setForm((prev) => {
      const exists = prev.assignedBranches.includes(branchId);
      const nextBranches = exists
        ? prev.assignedBranches.filter((id) => id !== branchId)
        : [...prev.assignedBranches, branchId];
      const nextBranchSet = new Set(nextBranches);
      const nextDepts = prev.assignedDepartments.filter((deptId) => {
        const dept = departments.find((d) => d._id === deptId);
        return dept && nextBranchSet.has(dept.branch?._id || dept.branch);
      });
      return { ...prev, assignedBranches: nextBranches, assignedDepartments: nextDepts };
    });
  };

  const toggleDepartment = (deptId) => {
    setForm((prev) => {
      const exists = prev.assignedDepartments.includes(deptId);
      const nextDepts = exists
        ? prev.assignedDepartments.filter((id) => id !== deptId)
        : [...prev.assignedDepartments, deptId];
      return { ...prev, assignedDepartments: nextDepts };
    });
  };

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (staff) => {
    setEditing(staff);
    setForm({
      name: staff.name || '',
      email: staff.email || '',
      phone: staff.phone || '',
      assignedBranches: (staff.assignedBranches || []).map((b) => b._id || b),
      assignedDepartments: (staff.assignedDepartments || []).map((d) => d._id || d),
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (form.assignedBranches.length === 0) {
      setFormError('Assign the staff member to at least one branch.');
      return;
    }

    setSaving(true);
    setFormError('');
    setFeedback({ type: '', message: '' });

    try {
      if (editing) {
        await organizationService.updateStaff(editing._id, {
          name: form.name.trim(),
          phone: form.phone.trim(),
          assignedBranches: form.assignedBranches,
          assignedDepartments: form.assignedDepartments,
        });
        setFeedback({ type: 'success', message: 'Staff member updated successfully.' });
      } else {
        const created = await organizationService.createStaff({
          name: form.name.trim(),
          email: form.email.trim().toLowerCase(),
          phone: form.phone.trim(),
          assignedBranches: form.assignedBranches,
          assignedDepartments: form.assignedDepartments,
        });
        setCreatedCredentials({
          name: created.staff.name,
          email: created.staff.email,
          temporaryPassword: created.temporaryPassword,
        });
        setCopied(false);
        setCopyFailed(false);
        setFeedback({ type: 'success', message: `Staff account created for ${created.staff.name}.` });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err.message || 'Could not save staff member.');
    } finally {
      setSaving(false);
    }
  };

  const copyTempPassword = async () => {
    const value = createdCredentials?.temporaryPassword;
    if (!value) return;
    setCopyFailed(false);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const helper = document.createElement('textarea');
        helper.value = value;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(helper);
        if (!ok) throw new Error('Copy command failed');
      }
      setCopied(true);
    } catch {
      setCopied(false);
      setCopyFailed(true);
    }
  };

  const confirmToggle = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    setFeedback({ type: '', message: '' });
    try {
      const nextStatus = !toggleTarget.isActive;
      await organizationService.setStaffStatus(toggleTarget._id, nextStatus);
      setFeedback({
        type: 'success',
        message: `${toggleTarget.name} is now ${nextStatus ? 'active' : 'inactive'}.`,
      });
      setToggleTarget(null);
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Could not update staff status.' });
    } finally {
      setToggling(false);
    }
  };

  return (
    <>
      <div className="sq-page-head">
        <div>
          <h1 className="sq-page-head__title">Staff Management</h1>
          <p className="sq-page-head__subtitle">
            Create staff accounts with one-time temporary passwords and assign branch/department access.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          <Button variant="secondary" size="sm" onClick={loadData} disabled={loading}>
            <RefreshCw size={14} aria-hidden="true" />
            Refresh
          </Button>
          <Button variant="primary" size="sm" onClick={openCreate} disabled={branches.length === 0}>
            <Plus size={15} aria-hidden="true" />
            Add Staff
          </Button>
        </div>
      </div>

      {branches.length === 0 && !loading && (
        <Alert variant="info">Create at least one branch before adding staff accounts.</Alert>
      )}
      {feedback.message && <Alert variant={feedback.type}>{feedback.message}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}

      <div className="card">
        {loading ? (
          <Loading label="Loading staff..." fullPage />
        ) : staffList.length === 0 ? (
          <div className="sq-empty">
            <Users size={28} aria-hidden="true" />
            <p className="sq-empty__title">No staff accounts yet</p>
            <p>Add staff members and assign them to branches and departments.</p>
          </div>
        ) : (
          <div className="sq-table-wrap">
            <table className="sq-table">
              <thead>
                <tr>
                  <th>Staff Member</th>
                  <th>Branches</th>
                  <th>Departments</th>
                  <th>Password Status</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {staffList.map((member) => (
                  <tr key={member._id}>
                    <td>
                      <div className="sq-table__primary">{member.name}</div>
                      <div className="sq-table__sub">{member.email} &middot; {member.phone}</div>
                    </td>
                    <td>
                      {(member.assignedBranches || []).map((b) => b.name).join(', ') || '—'}
                    </td>
                    <td>
                      {(member.assignedDepartments || []).map((d) => d.name).join(', ') || '—'}
                    </td>
                    <td>
                      {member.mustChangePassword ? (
                        <StatusBadge status="pending_approval" label="Must Change" />
                      ) : (
                        <StatusBadge status="approved" label="Updated" />
                      )}
                    </td>
                    <td><StatusBadge status={member.isActive} /></td>
                    <td>
                      <div className="sq-table__actions">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(member)}>
                          Edit
                        </Button>
                        <Button variant="secondary" size="sm" onClick={() => setToggleTarget(member)}>
                          {member.isActive ? 'Deactivate' : 'Activate'}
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
        title={editing ? 'Edit Staff Member' : 'Create Staff Account'}
        subtitle={
          editing
            ? 'Update contact details and assigned branches or departments.'
            : 'A cryptographically secure temporary password will be generated once.'
        }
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
              label="Full name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
            />
            <Input
              label="Phone number"
              type="tel"
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              required
            />
            <div className="sq-form-grid__full">
              <Input
                label="Email address"
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                readOnly={Boolean(editing)}
                required
              />
            </div>
            <div className="sq-form-grid__full">
              <p className="sq-field__label" style={{ marginBottom: 'var(--space-2)' }}>
                Assigned Branches <span className="sq-field__required">*</span>
              </p>
              <div className="sq-checkbox-grid">
                {branches.map((branch) => (
                  <label key={branch._id} className="sq-checkbox-item">
                    <input
                      type="checkbox"
                      checked={form.assignedBranches.includes(branch._id)}
                      onChange={() => toggleBranch(branch._id)}
                    />
                    <span>{branch.name}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="sq-form-grid__full">
              <p className="sq-field__label" style={{ marginBottom: 'var(--space-2)' }}>
                Assigned Departments (from selected branches)
              </p>
              {availableDepartments.length === 0 ? (
                <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-secondary)' }}>
                  Select one or more branches above to assign departments.
                </p>
              ) : (
                <div className="sq-checkbox-grid">
                  {availableDepartments.map((dept) => (
                    <label key={dept._id} className="sq-checkbox-item">
                      <input
                        type="checkbox"
                        checked={form.assignedDepartments.includes(dept._id)}
                        onChange={() => toggleDepartment(dept._id)}
                      />
                      <span>{dept.name}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="sq-modal-actions">
            <Button variant="secondary" size="sm" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={saving}>
              {saving ? <Loading label="Saving..." size="sm" /> : editing ? 'Save Changes' : 'Create Staff Account'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(createdCredentials)}
        onClose={() => setCreatedCredentials(null)}
        title="Temporary Staff Credentials"
        subtitle="Copy and share this password securely. It will not be shown again."
        size="sm"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <Alert variant="info">
            <strong>{createdCredentials?.name}</strong> ({createdCredentials?.email}) must change
            this password after their first login.
          </Alert>
          <div className="sq-secret-box">
            <input
              type="text"
              className="sq-secret-input"
              value={createdCredentials?.temporaryPassword || ''}
              readOnly
              spellCheck={false}
              autoComplete="off"
              aria-label="Temporary password"
              onFocus={(e) => e.target.select()}
            />
            <Button variant="secondary" size="sm" onClick={copyTempPassword}>
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
          {copyFailed && (
            <Alert variant="error">
              Automatic copy was blocked by your browser. Click the password field above to select
              all text and copy it manually.
            </Alert>
          )}
          <div className="sq-modal-actions" style={{ marginTop: 0 }}>
            <Button variant="primary" size="sm" onClick={() => setCreatedCredentials(null)}>
              Done
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={confirmToggle}
        loading={toggling}
        title={toggleTarget?.isActive ? `Deactivate ${toggleTarget.name}?` : `Activate ${toggleTarget?.name}?`}
        message={
          toggleTarget?.isActive
            ? 'Deactivating immediately revokes active sessions and prevents login.'
            : 'Activating restores login access for this staff member.'
        }
        confirmLabel={toggleTarget?.isActive ? 'Deactivate' : 'Activate'}
      />
    </>
  );
}
