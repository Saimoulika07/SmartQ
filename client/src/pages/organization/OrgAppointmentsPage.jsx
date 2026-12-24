import { useCallback, useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Play, RefreshCw, Search, UserX, XCircle } from 'lucide-react';
import { Alert, Button, Input, Loading, StatusBadge } from '../../components/index.js';
import { useSocket, useSocketEvent } from '../../context/SocketContext.jsx';
import { appointmentService } from '../../services/appointmentService.js';
import '../queue/QueuePages.css';

export function OrgAppointmentsPage() {
  const [appointments, setAppointments] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [date, setDate] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [items, rep] = await Promise.all([
        appointmentService.listManagedAppointments({
          date: date || undefined,
          status: status || undefined,
          search: search.trim() || undefined,
        }),
        appointmentService.getOrgReports(date || undefined),
      ]);
      setAppointments(items);
      setReport(rep);
    } catch (err) {
      setError(err.message || 'Unable to load organization appointments.');
    } finally {
      setLoading(false);
    }
  }, [date, status, search]);

  useEffect(() => {
    load();
  }, [load]);

  const { reconnectCount } = useSocket();
  useEffect(() => {
    if (reconnectCount > 0) load();
  }, [reconnectCount, load]);
  useSocketEvent('appointment:updated', () => load());
  useSocketEvent('capacity:updated', () => load());

  const runAction = async (id, fn, msg) => {
    setBusyId(id);
    setFeedback({ type: '', message: '' });
    try {
      await fn();
      setFeedback({ type: 'success', message: msg });
      load();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Operation failed.' });
    } finally {
      setBusyId('');
    }
  };

  return (
    <>
      <div className="sq-page-head">
        <div>
          <h1 className="sq-page-head__title">Organization Appointments</h1>
          <p className="sq-page-head__subtitle">
            Monitor daily shared capacity, search bookings, and manage appointment operations.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={load} disabled={loading}>
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </Button>
      </div>

      {feedback.message && <Alert variant={feedback.type}>{feedback.message}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}

      {report && (
        <section className="sq-stats-grid" aria-label="Daily appointment and capacity summary">
          <div className="card sq-stat-card">
            <span className="sq-stat-card__label">Daily Capacity ({report.businessDate})</span>
            <span className="sq-stat-card__value">{report.totals.totalDailyCapacity}</span>
            <span className="sq-stat-card__meta">
              {report.totals.totalRemainingCapacity} remaining
            </span>
          </div>
          <div className="card sq-stat-card">
            <span className="sq-stat-card__label">Appointments Booked</span>
            <span className="sq-stat-card__value">{report.totals.totalAppointmentsBooked}</span>
            <span className="sq-stat-card__meta">Walk-ins: {report.totals.totalWalkInsJoined}</span>
          </div>
          <div className="card sq-stat-card">
            <span className="sq-stat-card__label">Completed</span>
            <span className="sq-stat-card__value">{report.statusCounts?.COMPLETED ?? 0}</span>
            <span className="sq-stat-card__meta">Checked In: {report.statusCounts?.CHECKED_IN ?? 0}</span>
          </div>
          <div className="card sq-stat-card">
            <span className="sq-stat-card__label">Cancelled / No-Show</span>
            <span className="sq-stat-card__value">
              {(report.statusCounts?.CANCELLED ?? 0) + (report.statusCounts?.NO_SHOW ?? 0)}
            </span>
            <span className="sq-stat-card__meta">
              Cancelled: {report.statusCounts?.CANCELLED ?? 0} · No-Show: {report.statusCounts?.NO_SHOW ?? 0}
            </span>
          </div>
        </section>
      )}

      <div className="card sq-panel">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)', alignItems: 'flex-end' }}>
          <Input
            label="Search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Reference, customer, or service..."
          />
          <div className="sq-field">
            <label className="sq-label" htmlFor="org-appt-date">Date</label>
            <input
              id="org-appt-date"
              type="date"
              className="sq-input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div className="sq-field">
            <label className="sq-label" htmlFor="org-appt-status">Status</label>
            <select
              id="org-appt-status"
              className="sq-select"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="CHECKED_IN">Checked In</option>
              <option value="SERVING">Serving</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="NO_SHOW">No Show</option>
            </select>
          </div>
          <Button variant="primary" size="sm" onClick={load}>
            <Search size={14} aria-hidden="true" />
            Apply
          </Button>
        </div>
      </div>

      <div className="card">
        {loading ? (
          <Loading label="Loading appointments..." fullPage />
        ) : appointments.length === 0 ? (
          <div className="sq-empty">
            <Calendar size={28} aria-hidden="true" />
            <p className="sq-empty__title">No appointments found</p>
            <p>Adjust your filters or wait for customer bookings.</p>
          </div>
        ) : (
          <div className="sq-table-wrap">
            <table className="sq-table">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Date &amp; Slot</th>
                  <th>Customer</th>
                  <th>Branch / Service</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {appointments.map((a) => (
                  <tr key={a._id}>
                    <td><strong className="sq-table__primary">{a.appointmentReference}</strong></td>
                    <td>
                      <div>{a.appointmentDate}</div>
                      <div className="sq-table__sub">{a.startTime} – {a.endTime}</div>
                    </td>
                    <td>
                      <div>{a.customer?.name || '—'}</div>
                      <div className="sq-table__sub">{a.customer?.phone || a.customer?.email}</div>
                    </td>
                    <td>
                      <div>{a.service?.name}</div>
                      <div className="sq-table__sub">{a.branch?.name} &middot; {a.department?.name}</div>
                    </td>
                    <td><StatusBadge status={a.status} /></td>
                    <td>
                      <div className="sq-table__actions">
                        {a.status === 'CONFIRMED' && (
                          <Button
                            variant="accent"
                            size="sm"
                            disabled={busyId === a._id}
                            onClick={() => runAction(a._id, () => appointmentService.staffCheckIn(a._id), `${a.appointmentReference} checked in.`)}
                          >
                            <CheckCircle2 size={14} aria-hidden="true" />
                            Check In
                          </Button>
                        )}
                        {['CHECKED_IN', 'WAITING'].includes(a.status) && (
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={busyId === a._id}
                            onClick={() => runAction(a._id, () => appointmentService.staffStartServing(a._id), `Started serving ${a.appointmentReference}.`)}
                          >
                            <Play size={14} aria-hidden="true" />
                            Serve
                          </Button>
                        )}
                        {a.status === 'SERVING' && (
                          <Button
                            variant="accent"
                            size="sm"
                            disabled={busyId === a._id}
                            onClick={() => runAction(a._id, () => appointmentService.staffComplete(a._id), `${a.appointmentReference} completed.`)}
                          >
                            <CheckCircle2 size={14} aria-hidden="true" />
                            Complete
                          </Button>
                        )}
                        {['CONFIRMED', 'CHECKED_IN', 'WAITING'].includes(a.status) && (
                          <>
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={busyId === a._id}
                              onClick={() => runAction(a._id, () => appointmentService.staffMarkNoShow(a._id), `${a.appointmentReference} marked no-show.`)}
                            >
                              <UserX size={14} aria-hidden="true" />
                              No-Show
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busyId === a._id}
                              onClick={() => runAction(a._id, () => appointmentService.staffCancel(a._id), `${a.appointmentReference} cancelled.`)}
                            >
                              <XCircle size={14} aria-hidden="true" />
                              Cancel
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
