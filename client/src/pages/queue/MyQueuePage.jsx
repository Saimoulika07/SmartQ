import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, Ticket } from 'lucide-react';
import {
  Alert,
  Button,
  ConfirmDialog,
  Loading,
  StatusBadge,
} from '../../components/index.js';
import { useSocket, useSocketEvent } from '../../context/SocketContext.jsx';
import { queueService } from '../../services/queueService.js';
import './QueuePages.css';

export function MyQueuePage() {
  const [tickets, setTickets] = useState([]);
  const [includeHistory, setIncludeHistory] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const items = await queueService.getMyTickets(includeHistory);
      setTickets(items || []);
    } catch (err) {
      setError(err.message || 'Unable to load your queue tickets.');
    } finally {
      setLoading(false);
    }
  }, [includeHistory]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const { reconnectCount } = useSocket();
  useEffect(() => {
    if (reconnectCount > 0) loadTickets();
  }, [reconnectCount, loadTickets]);
  useSocketEvent('queue:updated', () => loadTickets());

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    setFeedback({ type: '', message: '' });
    try {
      await queueService.cancelTicket(cancelTarget._id);
      setFeedback({
        type: 'success',
        message: `Token ${cancelTarget.tokenNumber} has been cancelled.`,
      });
      setCancelTarget(null);
      loadTickets();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.message || 'Unable to cancel ticket.',
      });
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="container sq-queue-page">
      <div className="sq-page-head">
        <div>
          <h1 className="sq-page-head__title">My Queue</h1>
          <p className="sq-page-head__subtitle">
            Track your digital queue tokens and positions. Use Refresh to pull the latest status.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', alignItems: 'center' }}>
          <Button
            variant={includeHistory ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setIncludeHistory((prev) => !prev)}
          >
            {includeHistory ? 'Show Active Only' : 'Show History'}
          </Button>
          <Button variant="secondary" size="sm" onClick={loadTickets} disabled={loading}>
            <RefreshCw size={14} aria-hidden="true" />
            Refresh
          </Button>
          <Link to="/services">
            <Button variant="primary" size="sm">
              Browse Services
            </Button>
          </Link>
        </div>
      </div>

      {feedback.message && <Alert variant={feedback.type}>{feedback.message}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}

      {loading ? (
        <Loading label="Loading your queue tickets..." size="lg" fullPage />
      ) : tickets.length === 0 ? (
        <div className="card sq-empty">
          <Ticket size={28} aria-hidden="true" />
          <p className="sq-empty__title">
            {includeHistory ? 'No queue tickets yet' : 'No active queue tokens'}
          </p>
          <p>Browse available services to join an open digital queue.</p>
          <Link to="/services">
            <Button variant="primary" size="sm">
              Browse Services
            </Button>
          </Link>
        </div>
      ) : (
        <div className="sq-ticket-grid">
          {tickets.map((ticket) => (
            <article key={ticket._id} className="card sq-ticket-card">
              <div className="sq-ticket-card__head">
                <div>
                  <p className="sq-table__sub">Token Number</p>
                  <p className="sq-token-display">{ticket.tokenNumber}</p>
                  {ticket.requeuedFromTicket?.tokenNumber && (
                    <p className="sq-table__sub">
                      Requeued from <code>{ticket.requeuedFromTicket.tokenNumber}</code>
                    </p>
                  )}
                  {ticket.requeuedToTicket?.tokenNumber && (
                    <p className="sq-table__sub">
                      Requeued as <code>{ticket.requeuedToTicket.tokenNumber}</code>
                    </p>
                  )}
                </div>
                <StatusBadge status={ticket.status} />
              </div>

              {ticket.status === 'CALLED' && (
                <Alert variant="info" title="It is your turn!">
                  Please proceed to the counter
                  {ticket.counterLabel ? ` (${ticket.counterLabel})` : ''}.
                </Alert>
              )}

              {ticket.status === 'SERVING' && (
                <Alert variant="success" title="Currently being served">
                  Your service is in progress.
                </Alert>
              )}

              <div className="sq-ticket-stats">
                <div className="sq-ticket-stat">
                  <p className="sq-ticket-stat__label">Position</p>
                  <p className="sq-ticket-stat__value">
                    {ticket.status === 'WAITING'
                      ? `#${ticket.position}`
                      : ticket.status === 'CALLED' || ticket.status === 'SERVING'
                      ? 'Now'
                      : '—'}
                  </p>
                </div>
                <div className="sq-ticket-stat">
                  <p className="sq-ticket-stat__label">Customers Ahead</p>
                  <p className="sq-ticket-stat__value">
                    {ticket.customersAhead !== null && ticket.customersAhead !== undefined
                      ? ticket.customersAhead
                      : '—'}
                  </p>
                </div>
              </div>

              <dl className="sq-detail-grid" style={{ fontSize: 'var(--text-sm)' }}>
                <div className="sq-detail-item">
                  <dt>Organization</dt>
                  <dd>{ticket.organization?.name || '—'}</dd>
                </div>
                <div className="sq-detail-item">
                  <dt>Branch</dt>
                  <dd>{ticket.branch?.name || '—'}</dd>
                </div>
                <div className="sq-detail-item">
                  <dt>Department</dt>
                  <dd>{ticket.department?.name || '—'}</dd>
                </div>
                <div className="sq-detail-item">
                  <dt>Service</dt>
                  <dd>{ticket.service?.name || '—'}</dd>
                </div>
                <div className="sq-detail-item">
                  <dt>Joined At</dt>
                  <dd>{new Date(ticket.joinedAt).toLocaleString()}</dd>
                </div>
                <div className="sq-detail-item">
                  <dt>Session Status</dt>
                  <dd>
                    {ticket.queueSession?.status ? (
                      <StatusBadge status={ticket.queueSession.status} />
                    ) : (
                      '—'
                    )}
                  </dd>
                </div>
              </dl>

              {ticket.status === 'WAITING' && (
                <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 'var(--space-2)', borderTop: '1px solid var(--color-border)' }}>
                  <Button variant="secondary" size="sm" onClick={() => setCancelTarget(ticket)}>
                    Cancel Token
                  </Button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={confirmCancel}
        loading={cancelling}
        title={`Cancel token ${cancelTarget?.tokenNumber}?`}
        message="You will lose your current position in the queue and will need to rejoin if you still need this service."
        confirmLabel="Cancel Token"
      />
    </div>
  );
}
