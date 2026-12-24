import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Megaphone,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Settings,
  Square,
  UserX,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  Alert,
  Button,
  ConfirmDialog,
  Input,
  Loading,
  Modal,
  StatusBadge,
} from '../../components/index.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useSocket, useSocketEvent } from '../../context/SocketContext.jsx';
import { appointmentService } from '../../services/appointmentService.js';
import { queueService } from '../../services/queueService.js';
import { USER_ROLES } from '../../utils/constants.js';
import './QueuePages.css';

export function QueueSessionDetailPage({ basePath = '/organization/queues' }) {
  const { sessionId } = useParams();
  const { user } = useAuth();
  const { reconnectCount } = useSocket();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState('');
  const [counterLabel, setCounterLabel] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState({ type: '', message: '' });
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const [reopenConfirmOpen, setReopenConfirmOpen] = useState(false);
  const [requeueTarget, setRequeueTarget] = useState(null);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleForm, setScheduleForm] = useState(null);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [selectTarget, setSelectTarget] = useState(null);
  const [selectReason, setSelectReason] = useState('');

  // Tracks the latest requested sessionId to prevent stale responses from leaking across routes.
  const activeSessionIdRef = useRef(sessionId);

  const loadDetails = useCallback(
    async (targetSessionId = sessionId) => {
      setLoading(true);
      setError('');
      try {
        const details = await queueService.getSessionDetails(targetSessionId);
        if (activeSessionIdRef.current !== targetSessionId) return;
        setData(details);
      } catch (err) {
        if (activeSessionIdRef.current !== targetSessionId) return;
        setData(null);
        setError(err.message || 'Unable to load queue session.');
      } finally {
        if (activeSessionIdRef.current === targetSessionId) {
          setLoading(false);
        }
      }
    },
    [sessionId]
  );

  // Reset all session-scoped state whenever switching to a different queue session.
  useEffect(() => {
    activeSessionIdRef.current = sessionId;
    setData(null);
    setError('');
    setFeedback({ type: '', message: '' });
    setBusyAction('');
    setCloseConfirmOpen(false);
    setReopenConfirmOpen(false);
    setRequeueTarget(null);
    loadDetails(sessionId);
  }, [sessionId, loadDetails]);

  useEffect(() => {
    if (reconnectCount > 0) loadDetails(sessionId);
  }, [reconnectCount, sessionId, loadDetails]);

  useSocketEvent('queue:updated', (evt) => {
    if (!evt?.sessionId || evt.sessionId === sessionId) {
      loadDetails(sessionId);
    }
  });
  useSocketEvent('appointment:updated', () => loadDetails(sessionId));
  useSocketEvent('capacity:updated', () => loadDetails(sessionId));

  const applyAction = async (key, fn, successFallback) => {
    const requestSessionId = sessionId;
    setBusyAction(key);
    setFeedback({ type: '', message: '' });
    try {
      const result = await fn();
      if (activeSessionIdRef.current !== requestSessionId) return;
      setData({
        session: result.session,
        appointments: result.appointments || [],
        waitingTickets: result.waitingTickets,
        calledTickets: result.calledTickets,
        servingTickets: result.servingTickets,
        noShowTickets: result.noShowTickets,
        historyTickets: result.historyTickets,
      });
      setFeedback({ type: 'success', message: successFallback(result) });
    } catch (err) {
      if (activeSessionIdRef.current !== requestSessionId) return;
      setFeedback({ type: 'error', message: err.message || 'Operation failed.' });
    } finally {
      if (activeSessionIdRef.current === requestSessionId) {
        setBusyAction('');
      }
    }
  };

  if (loading && !data) {
    return <Loading label="Loading queue desk..." size="lg" fullPage />;
  }

  if (error && !data) {
    return (
      <div className="card sq-panel">
        <Alert variant="error">{error}</Alert>
        <div>
          <Link to={basePath}>
            <Button variant="secondary" size="sm">
              <ArrowLeft size={14} aria-hidden="true" />
              Back to Queues
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  if (!data?.session) {
    return <Loading label="Loading queue desk..." size="lg" fullPage />;
  }

  const {
    session,
    appointments = [],
    waitingTickets = [],
    calledTickets = [],
    servingTickets = [],
    noShowTickets = [],
    historyTickets = [],
  } = data;
  const counts = session?.counts || {};
  const capacity = session?.capacity || null;
  const apptCounts = session?.appointmentCounts || {};
  const checkedInAppointments = appointments.filter((a) => a.status === 'CHECKED_IN' || a.status === 'WAITING');
  const servingAppointments = appointments.filter((a) => a.status === 'SERVING');
  const isOpen = session?.status === 'OPEN';
  const isPaused = session?.status === 'PAUSED';
  const isClosed = session?.status === 'CLOSED';
  const canReopen =
    (user?.role === USER_ROLES.ORGANIZATION_ADMIN || user?.role === USER_ROLES.STAFF) &&
    isClosed &&
    Boolean(session?.canReopen);

  const openScheduleModal = async () => {
    setScheduleModalOpen(true);
    try {
      const res = await appointmentService.getServiceSchedule(session.service._id);
      setScheduleForm(res.schedule);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to load schedule.' });
    }
  };

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    if (!scheduleForm) return;
    setSavingSchedule(true);
    try {
      await appointmentService.updateServiceSchedule(session.service._id, {
        openTime: scheduleForm.openTime,
        closeTime: scheduleForm.closeTime,
        slotDurationMinutes: Number(scheduleForm.slotDurationMinutes),
        maxAppointmentsPerSlot: Number(scheduleForm.maxAppointmentsPerSlot),
        dailyCapacity: Number(scheduleForm.dailyCapacity),
        isAcceptingAppointments: Boolean(scheduleForm.isAcceptingAppointments),
      });
      setScheduleModalOpen(false);
      setFeedback({ type: 'success', message: 'Schedule and capacity updated.' });
      loadDetails(sessionId);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to update schedule.' });
    } finally {
      setSavingSchedule(false);
    }
  };

  const runApptAction = async (key, fn, msg) => {
    setBusyAction(key);
    setFeedback({ type: '', message: '' });
    try {
      await fn();
      setFeedback({ type: 'success', message: msg });
      await loadDetails(sessionId);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Appointment action failed.' });
    } finally {
      setBusyAction('');
    }
  };

  return (
    <>
      <div>
        <Link
          to={basePath}
          className="sq-auth__link"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 'var(--space-3)' }}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Back to Queues
        </Link>
        <div className="sq-page-head">
          <div>
            <h1 className="sq-page-head__title">{session.service?.name}</h1>
            <p className="sq-page-head__subtitle">
              {session.branch?.name} &middot; {session.department?.name} &middot; {session.businessDate}
              {session.reopenedAt && (
                <>
                  {' '}
                  &middot; Reopened {new Date(session.reopenedAt).toLocaleTimeString()}
                  {session.reopenedBy?.name ? ` by ${session.reopenedBy.name}` : ''}
                </>
              )}
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-2)' }}>
            <StatusBadge status={session.status} />
            <Button
              variant="secondary"
              size="sm"
              onClick={openScheduleModal}
              disabled={Boolean(busyAction)}
            >
              <Settings size={14} aria-hidden="true" />
              Schedule &amp; Capacity
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => loadDetails(sessionId)}
              disabled={Boolean(busyAction)}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Refresh
            </Button>
            {isOpen && (
              <Button
                variant="secondary"
                size="sm"
                disabled={Boolean(busyAction)}
                onClick={() =>
                  applyAction('pause', () => queueService.pauseSession(session._id), () => 'Queue paused.')
                }
              >
                <Pause size={14} aria-hidden="true" />
                Pause
              </Button>
            )}
            {isPaused && (
              <Button
                variant="accent"
                size="sm"
                disabled={Boolean(busyAction)}
                onClick={() =>
                  applyAction('resume', () => queueService.resumeSession(session._id), () => 'Queue resumed.')
                }
              >
                <Play size={14} aria-hidden="true" />
                Resume
              </Button>
            )}
            {!isClosed && (
              <Button
                variant="secondary"
                size="sm"
                disabled={Boolean(busyAction)}
                onClick={() => setCloseConfirmOpen(true)}
              >
                <Square size={14} aria-hidden="true" />
                Close Queue
              </Button>
            )}
            {canReopen && (
              <Button
                variant="accent"
                size="sm"
                disabled={Boolean(busyAction)}
                onClick={() => setReopenConfirmOpen(true)}
              >
                <RotateCcw size={14} aria-hidden="true" />
                Reopen Queue
              </Button>
            )}
          </div>
        </div>
      </div>

      {feedback.message && <Alert variant={feedback.type}>{feedback.message}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}

      {isClosed &&
        !canReopen &&
        (user?.role === USER_ROLES.ORGANIZATION_ADMIN || user?.role === USER_ROLES.STAFF) && (
        <Alert variant="info">
          This queue session is closed and belongs to a previous business date (
          {session.businessDate}). Only today&apos;s closed sessions can be reopened.
        </Alert>
      )}

      <section className="sq-stats-grid" aria-label="Queue counters">
        <div className="card sq-stat-card">
          <span className="sq-stat-card__label">Shared Capacity</span>
          <span className="sq-stat-card__value">
            {capacity ? `${capacity.remainingCapacity}/${capacity.totalCapacity}` : '—'}
          </span>
          {capacity && (
            <span className="sq-stat-card__meta">
              Appts: {capacity.appointmentsBooked} &middot; Walk-ins: {capacity.walkInsJoined}
            </span>
          )}
        </div>
        <div className="card sq-stat-card">
          <span className="sq-stat-card__label">Waiting Walk-ins</span>
          <span className="sq-stat-card__value">{counts.waiting ?? 0}</span>
        </div>
        <div className="card sq-stat-card">
          <span className="sq-stat-card__label">Checked-In Appts</span>
          <span className="sq-stat-card__value">{apptCounts.checkedIn ?? 0}</span>
          <span className="sq-stat-card__meta">Confirmed: {apptCounts.confirmed ?? 0}</span>
        </div>
        <div className="card sq-stat-card">
          <span className="sq-stat-card__label">Completed Today</span>
          <span className="sq-stat-card__value">
            {(counts.completed ?? 0) + (apptCounts.completed ?? 0)}
          </span>
          <span className="sq-stat-card__meta">
            Walk-ins: {counts.completed ?? 0} &middot; Appts: {apptCounts.completed ?? 0}
          </span>
        </div>
        <div className="card sq-stat-card">
          <span className="sq-stat-card__label">No Show</span>
          <span className="sq-stat-card__value">
            {(counts.noShow ?? 0) + (apptCounts.noShow ?? 0)}
          </span>
        </div>
      </section>

      <section className="card sq-panel">
        <div className="sq-toolbar">
          <div style={{ maxWidth: 260, flex: 1 }}>
            <Input
              label="Counter / Desk label (optional)"
              placeholder="e.g. Counter 2"
              value={counterLabel}
              onChange={(e) => setCounterLabel(e.target.value)}
            />
          </div>
          <Button
            variant="primary"
            size="md"
            disabled={!isOpen || (waitingTickets.length === 0 && checkedInAppointments.length === 0) || Boolean(busyAction)}
            onClick={() =>
              applyAction(
                'call-next',
                () => queueService.callNext(session._id, counterLabel.trim()),
                (res) =>
                  res.appointment
                    ? `Serving scheduled appointment ${res.appointment.appointmentReference}.`
                    : res.ticket
                    ? `Called walk-in token ${res.ticket.tokenNumber}.`
                    : 'No waiting customers or due appointments.'
              )
            }
          >
            {busyAction === 'call-next' ? (
              <Loading label="Calling..." size="sm" />
            ) : (
              <>
                <Megaphone size={16} aria-hidden="true" />
                Call Next Customer
              </>
            )}
          </Button>
        </div>
      </section>

      <section className="sq-desk-grid">
        <div className="card sq-desk-card sq-desk-card--highlight">
          <h2 style={{ fontSize: 'var(--text-lg)' }}>Called ({calledTickets.length})</h2>
          {calledTickets.length === 0 ? (
            <p className="sq-table__sub">No customers currently called.</p>
          ) : (
            calledTickets.map((t) => (
              <div key={t._id} className="sq-desk-ticket">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="sq-token-display" style={{ fontSize: 'var(--text-2xl)' }}>
                    {t.tokenNumber}
                  </span>
                  <StatusBadge status={t.status} />
                </div>
                <div className="sq-table__sub">
                  {t.customer?.name} &middot; {t.customer?.phone}
                  {t.recallCount > 0 ? ` · Recalled ${t.recallCount}x` : ''}
                </div>
                <div className="sq-desk-ticket__actions">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      applyAction(
                        `recall-${t._id}`,
                        () => queueService.recallTicket(t._id),
                        () => `Recalled token ${t.tokenNumber}.`
                      )
                    }
                  >
                    <Volume2 size={14} aria-hidden="true" />
                    Recall
                  </Button>
                  <Button
                    variant="accent"
                    size="sm"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      applyAction(
                        `serve-${t._id}`,
                        () => queueService.startServing(t._id),
                        () => `Started serving ${t.tokenNumber}.`
                      )
                    }
                  >
                    <Play size={14} aria-hidden="true" />
                    Start Serving
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      applyAction(
                        `noshow-${t._id}`,
                        () => queueService.markNoShow(t._id),
                        () => `Marked ${t.tokenNumber} as no-show.`
                      )
                    }
                  >
                    <UserX size={14} aria-hidden="true" />
                    No Show
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="card sq-desk-card sq-desk-card--serving">
          <h2 style={{ fontSize: 'var(--text-lg)' }}>Currently Serving ({servingTickets.length})</h2>
          {servingTickets.length === 0 ? (
            <p className="sq-table__sub">No customer currently being served.</p>
          ) : (
            servingTickets.map((t) => (
              <div key={t._id} className="sq-desk-ticket" style={{ backgroundColor: 'var(--color-white)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="sq-token-display" style={{ fontSize: 'var(--text-2xl)' }}>
                    {t.tokenNumber}
                  </span>
                  <StatusBadge status={t.status} />
                </div>
                <div className="sq-table__sub">
                  {t.customer?.name} &middot; {t.customer?.phone}
                </div>
                <div className="sq-desk-ticket__actions">
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      applyAction(
                        `complete-${t._id}`,
                        () => queueService.completeTicket(t._id),
                        () => `Completed token ${t.tokenNumber}.`
                      )
                    }
                  >
                    <CheckCircle2 size={14} aria-hidden="true" />
                    Complete Service
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="card">
        <div className="sq-panel" style={{ paddingBottom: 0 }}>
          <h2 style={{ fontSize: 'var(--text-lg)' }}>Waiting Queue ({waitingTickets.length})</h2>
        </div>
        {waitingTickets.length === 0 ? (
          <div className="sq-empty">
            <p>No customers waiting.</p>
          </div>
        ) : (
          <div className="sq-table-wrap">
            <table className="sq-table">
              <thead>
                <tr>
                  <th>Position</th>
                  <th>Token</th>
                  <th>Customer</th>
                  <th>Joined</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {waitingTickets.map((t) => (
                  <tr key={t._id}>
                    <td>#{t.position}</td>
                    <td><strong className="sq-table__primary">{t.tokenNumber}</strong></td>
                    <td>
                      <div>{t.customer?.name || '—'}</div>
                      <div className="sq-table__sub">{t.customer?.phone || ''}</div>
                    </td>
                    <td>{new Date(t.joinedAt).toLocaleTimeString()}</td>
                    <td><StatusBadge status={t.status} /></td>
                    <td>
                      <div className="sq-table__actions">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={!isOpen || Boolean(busyAction)}
                          onClick={() => {
                            setSelectTarget({
                              targetType: 'ticket',
                              targetId: t._id,
                              label: t.tokenNumber,
                            });
                            setSelectReason('');
                          }}
                        >
                          <Play size={14} aria-hidden="true" />
                          Select Manually
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card">
        <div className="sq-panel" style={{ paddingBottom: 0 }}>
          <h2 style={{ fontSize: 'var(--text-lg)' }}>No-Show History ({noShowTickets.length})</h2>
        </div>
        {noShowTickets.length === 0 ? (
          <div className="sq-empty">
            <p>No no-show tickets in this session.</p>
          </div>
        ) : (
          <div className="sq-table-wrap">
            <table className="sq-table">
              <thead>
                <tr>
                  <th>Token</th>
                  <th>Customer</th>
                  <th>Marked No-Show</th>
                  <th>Requeue Status</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {noShowTickets.map((t) => (
                  <tr key={t._id}>
                    <td>
                      <strong className="sq-table__primary">{t.tokenNumber}</strong>
                      <div className="sq-table__sub"><StatusBadge status={t.status} /></div>
                    </td>
                    <td>
                      <div>{t.customer?.name || '—'}</div>
                      <div className="sq-table__sub">{t.customer?.phone || ''}</div>
                    </td>
                    <td>{t.noShowAt ? new Date(t.noShowAt).toLocaleTimeString() : '—'}</td>
                    <td>
                      {t.requeuedToTicket ? (
                        <div>
                          <StatusBadge status="WAITING" label={`Requeued → ${t.requeuedToTicket.tokenNumber}`} />
                          {t.requeuedBy?.name && (
                            <div className="sq-table__sub">by {t.requeuedBy.name}</div>
                          )}
                        </div>
                      ) : (
                        <span className="sq-table__sub">Eligible</span>
                      )}
                    </td>
                    <td>
                      <div className="sq-table__actions">
                        {!t.requeuedToTicket && isOpen && (
                          <Button
                            variant="accent"
                            size="sm"
                            disabled={Boolean(busyAction)}
                            onClick={() => setRequeueTarget(t)}
                          >
                            <RotateCcw size={14} aria-hidden="true" />
                            Requeue
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {historyTickets.length > 0 && (
        <section className="card">
          <div className="sq-panel" style={{ paddingBottom: 0 }}>
            <h2 style={{ fontSize: 'var(--text-lg)' }}>Recent Completed / Closed Tokens</h2>
          </div>
          <div className="sq-table-wrap">
            <table className="sq-table">
              <thead>
                <tr>
                  <th>Token</th>
                  <th>Customer</th>
                  <th>Status</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {historyTickets.map((t) => (
                  <tr key={t._id}>
                    <td><strong className="sq-table__primary">{t.tokenNumber}</strong></td>
                    <td>{t.customer?.name || '—'}</td>
                    <td><StatusBadge status={t.status} /></td>
                    <td>{new Date(t.updatedAt).toLocaleTimeString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <ConfirmDialog
        isOpen={closeConfirmOpen}
        onClose={() => setCloseConfirmOpen(false)}
        onConfirm={() => {
          setCloseConfirmOpen(false);
          applyAction('close', () => queueService.closeSession(session._id), () => 'Queue session closed.');
        }}
        loading={busyAction === 'close'}
        title="Close queue session?"
        message="Closing prevents new customers from joining today's queue. Existing tickets and history are preserved."
        confirmLabel="Close Queue"
      />

      <ConfirmDialog
        isOpen={Boolean(requeueTarget)}
        onClose={() => setRequeueTarget(null)}
        onConfirm={() => {
          const target = requeueTarget;
          setRequeueTarget(null);
          applyAction(
            `requeue-${target._id}`,
            () => queueService.requeueTicket(target._id),
            (res) =>
              `No-show token ${target.tokenNumber} requeued as ${res.ticket?.tokenNumber}.`
          );
        }}
        loading={Boolean(busyAction && busyAction.startsWith('requeue-'))}
        title={`Requeue no-show token ${requeueTarget?.tokenNumber}?`}
        message="This keeps the original ticket as NO_SHOW and creates a new WAITING ticket at the end of the queue with the next sequential token number."
        confirmLabel="Requeue Customer"
        variant="accent"
      />

      <ConfirmDialog
        isOpen={reopenConfirmOpen}
        onClose={() => setReopenConfirmOpen(false)}
        onConfirm={() => {
          setReopenConfirmOpen(false);
          applyAction(
            'reopen',
            () => queueService.reopenSession(session._id),
            () => 'Queue session reopened. Token numbering continues from the previous sequence.'
          );
        }}
        loading={busyAction === 'reopen'}
        title="Reopen closed queue session?"
        message="Reopening sets today's queue back to OPEN so new customers can join. Existing ticket history is preserved and token numbering continues from the previous counter."
        confirmLabel="Reopen Queue"
        variant="accent"
      />

      {servingAppointments.length > 0 && (
        <section className="card sq-panel" style={{ borderColor: 'var(--color-teal)' }}>
          <h2 style={{ fontSize: 'var(--text-lg)', marginBottom: 'var(--space-2)' }}>
            Currently Serving Appointment
          </h2>
          {servingAppointments.map((a) => (
            <div key={a._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
              <div>
                <strong className="sq-token-display" style={{ fontSize: 'var(--text-xl)' }}>{a.appointmentReference}</strong>
                <div className="sq-table__sub">
                  {a.customer?.name} &middot; Slot {a.startTime}–{a.endTime}
                </div>
              </div>
              <Button
                variant="accent"
                size="sm"
                disabled={Boolean(busyAction)}
                onClick={() =>
                  runApptAction(
                    `appt-complete-${a._id}`,
                    () => appointmentService.staffComplete(a._id),
                    `Completed appointment ${a.appointmentReference}.`
                  )
                }
              >
                <CheckCircle2 size={14} aria-hidden="true" />
                Complete Appointment
              </Button>
            </div>
          ))}
        </section>
      )}

      <section className="card">
        <div className="sq-panel" style={{ paddingBottom: 0 }}>
          <h2 style={{ fontSize: 'var(--text-lg)' }}>
            <Calendar size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} aria-hidden="true" />
            Today&apos;s Appointments ({appointments.length})
          </h2>
        </div>
        {appointments.length === 0 ? (
          <div className="sq-empty">
            <p className="sq-empty__title">No appointments for {session.businessDate}</p>
            <p>Booked appointments for this service will appear here.</p>
          </div>
        ) : (
          <div className="sq-table-wrap">
            <table className="sq-table">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Slot</th>
                  <th>Customer</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {appointments.map((a) => (
                  <tr key={a._id}>
                    <td><strong className="sq-table__primary">{a.appointmentReference}</strong></td>
                    <td>{a.startTime} – {a.endTime}</td>
                    <td>
                      <div>{a.customer?.name || '—'}</div>
                      <div className="sq-table__sub">{a.customer?.phone || a.customer?.email}</div>
                    </td>
                    <td><StatusBadge status={a.status} /></td>
                    <td>
                      <div className="sq-table__actions">
                        {a.status === 'CONFIRMED' && (
                          <Button
                            variant="accent"
                            size="sm"
                            disabled={Boolean(busyAction)}
                            onClick={() =>
                              runApptAction(
                                `appt-checkin-${a._id}`,
                                () => appointmentService.staffCheckIn(a._id),
                                `Checked in ${a.appointmentReference}.`
                              )
                            }
                          >
                            <CheckCircle2 size={14} aria-hidden="true" />
                            Check In
                          </Button>
                        )}
                        {['CHECKED_IN', 'WAITING'].includes(a.status) && (
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={Boolean(busyAction)}
                            onClick={() =>
                              runApptAction(
                                `appt-serve-${a._id}`,
                                () => appointmentService.staffStartServing(a._id, counterLabel.trim()),
                                `Started serving ${a.appointmentReference}.`
                              )
                            }
                          >
                            <Play size={14} aria-hidden="true" />
                            Start Serving
                          </Button>
                        )}
                        {a.status === 'SERVING' && (
                          <Button
                            variant="accent"
                            size="sm"
                            disabled={Boolean(busyAction)}
                            onClick={() =>
                              runApptAction(
                                `appt-complete-${a._id}`,
                                () => appointmentService.staffComplete(a._id),
                                `Completed ${a.appointmentReference}.`
                              )
                            }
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
                              disabled={Boolean(busyAction)}
                              onClick={() =>
                                runApptAction(
                                  `appt-noshow-${a._id}`,
                                  () => appointmentService.staffMarkNoShow(a._id),
                                  `Marked ${a.appointmentReference} no-show.`
                                )
                              }
                            >
                              <UserX size={14} aria-hidden="true" />
                              No-Show
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={Boolean(busyAction)}
                              onClick={() =>
                                runApptAction(
                                  `appt-cancel-${a._id}`,
                                  () => appointmentService.staffCancel(a._id),
                                  `Cancelled ${a.appointmentReference}.`
                                )
                              }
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
      </section>

      <Modal
        isOpen={scheduleModalOpen}
        onClose={() => setScheduleModalOpen(false)}
        title={`Schedule & Capacity: ${session.service?.name || ''}`}
      >
        {!scheduleForm ? (
          <Loading label="Loading schedule..." />
        ) : (
          <form onSubmit={handleSaveSchedule} style={{ display: 'grid', gap: 'var(--space-3)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-2)' }}>
              <Input
                label="Open Time (HH:MM)"
                value={scheduleForm.openTime}
                onChange={(e) => setScheduleForm({ ...scheduleForm, openTime: e.target.value })}
              />
              <Input
                label="Close Time (HH:MM)"
                value={scheduleForm.closeTime}
                onChange={(e) => setScheduleForm({ ...scheduleForm, closeTime: e.target.value })}
              />
              <Input
                label="Slot Duration (min)"
                type="number"
                min={5}
                value={scheduleForm.slotDurationMinutes}
                onChange={(e) => setScheduleForm({ ...scheduleForm, slotDurationMinutes: e.target.value })}
              />
              <Input
                label="Max Appts / Slot"
                type="number"
                min={1}
                value={scheduleForm.maxAppointmentsPerSlot}
                onChange={(e) => setScheduleForm({ ...scheduleForm, maxAppointmentsPerSlot: e.target.value })}
              />
            </div>
            <Input
              label={`Daily Shared Capacity${scheduleForm.adminMaxDailyCapacity ? ` (Max ${scheduleForm.adminMaxDailyCapacity})` : ''}`}
              type="number"
              min={1}
              max={scheduleForm.adminMaxDailyCapacity || 1000}
              value={scheduleForm.dailyCapacity}
              onChange={(e) => setScheduleForm({ ...scheduleForm, dailyCapacity: e.target.value })}
            />
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 'var(--text-sm)' }}>
              <input
                type="checkbox"
                checked={Boolean(scheduleForm.isAcceptingAppointments)}
                onChange={(e) =>
                  setScheduleForm({ ...scheduleForm, isAcceptingAppointments: e.target.checked })
                }
              />
              Accepting online appointments
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
              <Button variant="secondary" size="sm" onClick={() => setScheduleModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={savingSchedule}>
                {savingSchedule ? 'Saving...' : 'Save Schedule'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(selectTarget)}
        onClose={() => setSelectTarget(null)}
        title={`Select ${selectTarget?.label || 'Patient'} Manually`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const target = selectTarget;
            const reason = selectReason.trim();
            setSelectTarget(null);
            applyAction(
              `select-${target.targetId}`,
              () =>
                queueService.selectPatient(session._id, {
                  targetType: target.targetType,
                  targetId: target.targetId,
                  reason,
                  counterLabel: counterLabel.trim() || undefined,
                }),
              (res) =>
                res.isPriorityOverride
                  ? `Priority override recorded: now serving ${target.label}.`
                  : `Manually selected ${target.label} for service.`
            );
          }}
          style={{ display: 'grid', gap: 'var(--space-3)' }}
        >
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)' }}>
            If selecting this patient overrides an earlier walk-in or a due checked-in appointment, a reason is required and will be logged in the session audit trail.
          </p>
          <Input
            label="Reason (required for priority override)"
            value={selectReason}
            onChange={(e) => setSelectReason(e.target.value)}
            placeholder="e.g. Urgent medical priority / elderly assistance"
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
            <Button variant="secondary" size="sm" onClick={() => setSelectTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={Boolean(busyAction)}>
              Confirm Selection
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
