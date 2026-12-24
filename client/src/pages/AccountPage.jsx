import { useState } from 'react';
import { Building2, KeyRound, RefreshCw, ShieldCheck, UserCircle2 } from 'lucide-react';
import { Alert, Button, Input, Loading } from '../components/index.js';
import { useAuth } from '../hooks/useAuth.js';
import { ORGANIZATION_STATUS_LABELS, ROLE_LABELS } from '../utils/constants.js';
import './AccountPage.css';

const STRONG_PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,128}$/;

export function AccountPage() {
  const { user, updateProfile, changePassword, refreshUser } = useAuth();
  const [refreshingAssignments, setRefreshingAssignments] = useState(false);

  const handleRefreshAssignments = async () => {
    setRefreshingAssignments(true);
    try {
      await refreshUser();
    } finally {
      setRefreshingAssignments(false);
    }
  };

  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
  });
  const [profileStatus, setProfileStatus] = useState({ type: '', message: '' });
  const [profileSaving, setProfileSaving] = useState(false);

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmNewPassword: '',
  });
  const [passwordStatus, setPasswordStatus] = useState({ type: '', message: '' });
  const [passwordSaving, setPasswordSaving] = useState(false);

  const handleProfileSubmit = async (event) => {
    event.preventDefault();
    setProfileStatus({ type: '', message: '' });
    setProfileSaving(true);
    try {
      await updateProfile({
        name: profileForm.name.trim(),
        phone: profileForm.phone.trim(),
      });
      setProfileStatus({ type: 'success', message: 'Profile updated successfully.' });
    } catch (error) {
      setProfileStatus({ type: 'error', message: error.message || 'Could not update profile.' });
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordSubmit = async (event) => {
    event.preventDefault();
    setPasswordStatus({ type: '', message: '' });

    if (!STRONG_PASSWORD_PATTERN.test(passwordForm.newPassword)) {
      setPasswordStatus({
        type: 'error',
        message: 'New password must be 8+ characters with uppercase, lowercase, and a number.',
      });
      return;
    }

    if (passwordForm.newPassword !== passwordForm.confirmNewPassword) {
      setPasswordStatus({ type: 'error', message: 'New passwords do not match.' });
      return;
    }

    setPasswordSaving(true);
    try {
      await changePassword(passwordForm);
      setPasswordForm({ currentPassword: '', newPassword: '', confirmNewPassword: '' });
      setPasswordStatus({
        type: 'success',
        message: 'Password changed. All previous sessions have been revoked.',
      });
    } catch (error) {
      setPasswordStatus({ type: 'error', message: error.message || 'Could not change password.' });
    } finally {
      setPasswordSaving(false);
    }
  };

  const roleLabel = ROLE_LABELS[user?.role] || user?.role;
  const orgStatus = user?.organization?.status;
  const orgStatusLabel = ORGANIZATION_STATUS_LABELS[orgStatus] || orgStatus;

  return (
    <div className="container sq-account">
      <section className="card sq-account__summary">
        <div className="sq-account__identity">
          <div className="sq-account__avatar" aria-hidden="true">
            <UserCircle2 size={32} strokeWidth={1.75} />
          </div>
          <div>
            <h1 className="sq-account__name">{user?.name}</h1>
            <p className="sq-account__email">{user?.email}</p>
          </div>
        </div>
        <div className="sq-account__badges">
          <span className="sq-account-pill sq-account-pill--blue">
            <ShieldCheck size={14} aria-hidden="true" />
            {roleLabel}
          </span>
          {user?.organization && (
            <span className="sq-account-pill sq-account-pill--warning">
              <Building2 size={14} aria-hidden="true" />
              {user.organization.name} &middot; {orgStatusLabel}
            </span>
          )}
        </div>
      </section>

      {user?.mustChangePassword && (
        <Alert variant="error" title="Password change required">
          Your account was created with a temporary password. Please update your password below
          before continuing.
        </Alert>
      )}

      {user?.organization?.status === 'pending_approval' && (
        <Alert variant="info" title="Organization awaiting Administrator approval">
          Your organization registration for <strong>{user.organization.name}</strong> has been
          received and is currently <strong>Pending Approval</strong>. Organization management tools
          will unlock once approved.
        </Alert>
      )}

      {user?.organization?.status === 'rejected' && (
        <Alert variant="error" title="Organization registration rejected">
          Your registration for <strong>{user.organization.name}</strong> was rejected.
          {user.organization.rejectionReason ? ` Reason: ${user.organization.rejectionReason}` : ''}
        </Alert>
      )}

      {user?.organization?.status === 'suspended' && (
        <Alert variant="error" title="Organization suspended">
          <strong>{user.organization.name}</strong> is currently suspended.
          {user.organization.suspensionReason ? ` Reason: ${user.organization.suspensionReason}` : ''}
        </Alert>
      )}

      {user?.role === 'staff' && (
        <section className="card sq-account__panel" aria-labelledby="assignments-heading">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
            <div>
              <h2 id="assignments-heading" className="sq-account__panel-title">
                Assigned Branches &amp; Departments
              </h2>
              <p className="sq-account__panel-subtitle">
                Live authorization scope loaded from the SmartQ backend.
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={handleRefreshAssignments} disabled={refreshingAssignments}>
              <RefreshCw size={14} aria-hidden="true" />
              {refreshingAssignments ? 'Refreshing...' : 'Refresh'}
            </Button>
          </div>
          <dl className="sq-detail-grid">
            <div className="sq-detail-item">
              <dt>Assigned Branches</dt>
              <dd>
                {(user.assignedBranches || []).length > 0
                  ? user.assignedBranches.map((b) => (typeof b === 'object' ? b.name : b)).join(', ')
                  : 'None assigned'}
              </dd>
            </div>
            <div className="sq-detail-item">
              <dt>Assigned Departments</dt>
              <dd>
                {(user.assignedDepartments || []).length > 0
                  ? user.assignedDepartments.map((d) => (typeof d === 'object' ? d.name : d)).join(', ')
                  : 'None assigned'}
              </dd>
            </div>
          </dl>
        </section>
      )}

      <div className="sq-account__grid">
        <section className="card sq-account__panel" aria-labelledby="profile-heading">
          <h2 id="profile-heading" className="sq-account__panel-title">
            Profile Details
          </h2>
          <p className="sq-account__panel-subtitle">
            Update your name and contact phone number. Role and email cannot be modified here.
          </p>

          {profileStatus.message && (
            <Alert variant={profileStatus.type}>{profileStatus.message}</Alert>
          )}

          <form className="sq-account__form" onSubmit={handleProfileSubmit}>
            <Input
              label="Full name"
              name="name"
              value={profileForm.name}
              onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
              required
            />
            <Input
              label="Phone number"
              name="phone"
              type="tel"
              value={profileForm.phone}
              onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
              required={user?.role !== 'super_admin'}
            />
            <Input label="Email address" value={user?.email || ''} readOnly />
            <Button type="submit" variant="primary" disabled={profileSaving}>
              {profileSaving ? <Loading label="Saving..." size="sm" /> : 'Save Profile'}
            </Button>
          </form>
        </section>

        <section className="card sq-account__panel" aria-labelledby="password-heading">
          <h2 id="password-heading" className="sq-account__panel-title">
            <KeyRound size={18} aria-hidden="true" />
            Change Password
          </h2>
          <p className="sq-account__panel-subtitle">
            Updating your password automatically revokes all previous refresh tokens.
          </p>

          {passwordStatus.message && (
            <Alert variant={passwordStatus.type}>{passwordStatus.message}</Alert>
          )}

          <form className="sq-account__form" onSubmit={handlePasswordSubmit}>
            <Input
              label="Current password"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              value={passwordForm.currentPassword}
              onChange={(e) =>
                setPasswordForm((p) => ({ ...p, currentPassword: e.target.value }))
              }
              required
            />
            <Input
              label="New password"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              value={passwordForm.newPassword}
              onChange={(e) => setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))}
              helperText="8+ characters with uppercase, lowercase, and a number."
              required
            />
            <Input
              label="Confirm new password"
              name="confirmNewPassword"
              type="password"
              autoComplete="new-password"
              value={passwordForm.confirmNewPassword}
              onChange={(e) =>
                setPasswordForm((p) => ({ ...p, confirmNewPassword: e.target.value }))
              }
              required
            />
            <Button type="submit" variant="secondary" disabled={passwordSaving}>
              {passwordSaving ? <Loading label="Updating..." size="sm" /> : 'Update Password'}
            </Button>
          </form>
        </section>
      </div>
    </div>
  );
}
