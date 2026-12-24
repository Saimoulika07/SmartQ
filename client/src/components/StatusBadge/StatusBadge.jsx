import './StatusBadge.css';

const STATUS_META = {
  pending_approval: { label: 'Pending Approval', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'danger' },
  suspended: { label: 'Suspended', tone: 'danger' },
  active: { label: 'Active', tone: 'success' },
  inactive: { label: 'Inactive', tone: 'neutral' },
  // Queue Session Statuses
  OPEN: { label: 'Open', tone: 'success' },
  PAUSED: { label: 'Paused', tone: 'warning' },
  CLOSED: { label: 'Closed', tone: 'neutral' },
  NOT_OPEN: { label: 'Not Open', tone: 'neutral' },
  // Queue Ticket & Appointment Statuses
  CONFIRMED: { label: 'Confirmed', tone: 'info' },
  CHECKED_IN: { label: 'Checked In', tone: 'warning' },
  WAITING: { label: 'Waiting', tone: 'info' },
  CALLED: { label: 'Called', tone: 'warning' },
  SERVING: { label: 'Serving', tone: 'success' },
  COMPLETED: { label: 'Completed', tone: 'neutral' },
  NO_SHOW: { label: 'No Show', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'danger' },
};

export function StatusBadge({ status, label }) {
  const normalized = typeof status === 'boolean' ? (status ? 'active' : 'inactive') : status;
  const meta = STATUS_META[normalized] || { label: label || String(status || 'Unknown'), tone: 'neutral' };

  return (
    <span className={`sq-status-badge sq-status-badge--${meta.tone}`}>
      {label || meta.label}
    </span>
  );
}
