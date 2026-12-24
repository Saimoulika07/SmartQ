import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, CheckCircle2, Eye, RefreshCw, XCircle } from 'lucide-react';
import {
  Alert,
  Button,
  ConfirmDialog,
  Loading,
  Modal,
  StatusBadge,
} from '../../components/index.js';
import { useSocket, useSocketEvent } from '../../context/SocketContext.jsx';
import { appointmentService } from '../../services/appointmentService.js';
import '../queue/QueuePages.css';

const ACTIVE_STATUSES = new Set(['CONFIRMED', 'CHECKED_IN', 'WAITING', 'SERVING']);

export function MyAppointmentsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState({ type: '', message: '' });
  const [cancelTarget, setCancelTarget] = useState(null);
  const [detailTarget, setDetailTarget] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await appointmentService.getMyAppointments('all');
      setItems(list);
    } catch (err) {
      setError(err.message || 'Unable to load your appointments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const { reconnectCount } = useSocket();
  useEffect(() => {
    if (reconnectCount > 0) load();
  }, [reconnectCount, load]);
  useSocketEvent('appointment:updated', () => load());

  const upcoming = useMemo(() => items.filter((a) => ACTIVE_STATUSES.has(a.status)), [items]);
  const past = useMemo(() => items.filter((a) => !ACTIVE_STATUSES.has(a.status)), [items]);

  const handleCheckIn = async (appt) => {
    setBusyId(appt._id);
    setFeedback({ type: '', message: '' });
    try {
      const updated = await appointmentService.customerCheckIn(appt._id);
      setFeedback({
        type: 'success',
        message: `Checked in for ${updated.appointmentReference}. You will be called at your scheduled time.`,
      });
      load();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Check-in failed.' });
    } finally {
      setBusyId('');
    }
  };

  const handleCancel = async () => {
    if (!cancelTarget) return;
    setBusyId(cancelTarget._id);
    setFeedback({ type: '', message: '' });
    try {
      await appointmentService.customerCancel(cancelTarget._id, 'Cancelled by customer');
      setFeedback({
        type: 'success',
        message: `Appointment ${cancelTarget.appointmentReference} cancelled.`,
      });
      setCancelTarget(null);
      load();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Could not cancel appointment.' });
      setCancelTarget(null);
    } finally {
      setBusyId('');
    }
  };

  const renderTable = (rows, isUpcoming) => (
    <div className="sq-table-wrap">
      <table className="sq-table">
        <thead>
          <tr>
            <th>Reference</th>
            <th>Date &amp; Time</th>
            <th>Service / Branch</th>
            <th>Status</th>
            <th style={{ textAlign: 'right' }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((a) => (
            <tr key={a._id}>
              <td><strong className="sq-table__primary">{a.appointmentReference}</strong></td>
              <td>
                <div>{a.appointmentDate}</div>
                <div className="sq-table__sub">{a.startTime} – {a.endTime}</div>
              </td>
              <td>
                <div>{a.service?.name}</div>
                <div className="sq-table__sub">{a.organization?.name} &middot; {a.branch?.name}</div>
              </td>
              <td><StatusBadge status={a.status} /></td>
              <td>
                <div className="sq-table__actions">
                  <Button variant="ghost" size="sm" onClick={() => setDetailTarget(a)}>
                    <Eye size={14} aria-hidden="true" />
                    Details
                  </Button>
                  {isUpcoming && a.status === 'CONFIRMED' && (
                    <Button
                      variant="accent"
                      size="sm"
                      disabled={busyId === a._id}
                      onClick={() => handleCheckIn(a)}
                    >
                      <CheckCircle2 size={14} aria-hidden="true" />
                      Check In
                    </Button>
                  )}
                  {isUpcoming && ['CONFIRMED', 'CHECKED_IN', 'WAITING'].includes(a.status) && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busyId === a._id}
                      onClick={() => setCancelTarget(a)}
                    >
                      <XCircle size={14} aria-hidden="true" />
                      Cancel
                    </Button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="container sq-queue-page">
      <div className="sq-page-head">
        <div>
          <h1 className="sq-page-head__title">My Appointments</h1>
          <p className="sq-page-head__subtitle">
            View upcoming bookings, check in on arrival, and review past appointment history.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <Button variant="secondary" size="sm" onClick={load} disabled={loading}>
            <RefreshCw size={14} aria-hidden="true" />
            Refresh
          </Button>
          <Link to="/appointments/book">
            <Button variant="primary" size="sm">
              <Calendar size={14} aria-hidden="true" />
              Book Appointment
            </Button>
          </Link>
        </div>
      </div>

      {feedback.message && <Alert variant={feedback.type}>{feedback.message}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}

      <section className="card">
        <div className="sq-panel" style={{ paddingBottom: 0 }}>
          <h2 style={{ fontSize: 'var(--text-lg)' }}>Upcoming Appointments</h2>
        </div>
        {loading ? (
          <Loading label="Loading appointments..." fullPage />
        ) : upcoming.length === 0 ? (
          <div className="sq-empty">
            <Calendar size={28} aria-hidden="true" />
            <p className="sq-empty__title">No upcoming appointments</p>
            <p>Book a time slot from Available Services or the Book Appointment page.</p>
          </div>
        ) : (
          renderTable(upcoming, true)
        )}
      </section>

      {past.length > 0 && (
        <section className="card">
          <div className="sq-panel" style={{ paddingBottom: 0 }}>
            <h2 style={{ fontSize: 'var(--text-lg)' }}>Past Appointments</h2>
          </div>
          {renderTable(past, false)}
        </section>
      )}

      <ConfirmDialog
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleCancel}
        loading={Boolean(cancelTarget && busyId === cancelTarget._id)}
        title={`Cancel appointment ${cancelTarget?.appointmentReference}?`}
        message="Cancelling before the configured deadline releases your reserved slot capacity."
        confirmLabel="Cancel Appointment"
      />

      <Modal
        isOpen={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={`Appointment ${detailTarget?.appointmentReference || ''}`}
      >
        {detailTarget && (
          <div style={{ display: 'grid', gap: 'var(--space-2)', fontSize: 'var(--text-sm)' }}>
            <div><strong>Status:</strong> <StatusBadge status={detailTarget.status} /></div>
            <div><strong>Organization:</strong> {detailTarget.organization?.name}</div>
            <div><strong>Branch:</strong> {detailTarget.branch?.name} ({detailTarget.branch?.city})</div>
            <div><strong>Department:</strong> {detailTarget.department?.name}</div>
            <div><strong>Service:</strong> {detailTarget.service?.name}</div>
            <div><strong>Date &amp; Time:</strong> {detailTarget.appointmentDate} at {detailTarget.startTime} – {detailTarget.endTime}</div>
            {detailTarget.notes && <div><strong>Notes:</strong> {detailTarget.notes}</div>}
            {detailTarget.checkedInAt && (
              <div><strong>Checked In:</strong> {new Date(detailTarget.checkedInAt).toLocaleString()}</div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
