import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, Clock, GitBranch, Layers, RefreshCw, Search, Ticket } from 'lucide-react';
import {
  Alert,
  Button,
  Input,
  Loading,
  Modal,
  StatusBadge,
} from '../../components/index.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useSocketEvent } from '../../context/SocketContext.jsx';
import { queueService } from '../../services/queueService.js';
import { USER_ROLES } from '../../utils/constants.js';
import './QueuePages.css';

export function AvailableServicesPage() {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [services, setServices] = useState([]);
  const [organizations, setOrganizations] = useState([]);
  const [businessDate, setBusinessDate] = useState('');
  const [orgFilter, setOrgFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const [joiningId, setJoiningId] = useState(null);
  const [joinedTicket, setJoinedTicket] = useState(null);

  const loadServices = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await queueService.listPublicServices({
        organizationId: orgFilter || undefined,
        search: search.trim() || undefined,
      });
      setServices(data.items || []);
      setOrganizations(data.organizations || []);
      setBusinessDate(data.businessDate || '');
    } catch (err) {
      setError(err.message || 'Unable to load available services.');
    } finally {
      setLoading(false);
    }
  }, [orgFilter, search]);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  useSocketEvent('capacity:updated', () => loadServices());
  useSocketEvent('queue:updated', () => loadServices());

  const handleJoin = async (service) => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: { pathname: '/services' } } });
      return;
    }

    if (user?.role !== USER_ROLES.CUSTOMER) {
      setFeedback({
        type: 'error',
        message: 'Only customer accounts can join digital queues.',
      });
      return;
    }

    setJoiningId(service._id);
    setFeedback({ type: '', message: '' });
    try {
      const ticket = await queueService.joinQueue(service._id);
      setJoinedTicket(ticket);
      setFeedback({
        type: 'success',
        message: `You joined the queue with token ${ticket.tokenNumber}.`,
      });
      loadServices();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.message || 'Unable to join queue.',
      });
    } finally {
      setJoiningId(null);
    }
  };

  return (
    <div className="container sq-queue-page">
      <div className="sq-page-head">
        <div>
          <h1 className="sq-page-head__title">Available Queue Services</h1>
          <p className="sq-page-head__subtitle">
            Browse approved organizations and join open digital queues for{' '}
            <strong>{businessDate || 'today'}</strong>.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          <Button variant="secondary" size="sm" onClick={loadServices} disabled={loading}>
            <RefreshCw size={14} aria-hidden="true" />
            Refresh
          </Button>
          {isAuthenticated && user?.role === USER_ROLES.CUSTOMER && (
            <Link to="/my-queue">
              <Button variant="primary" size="sm">
                <Ticket size={14} aria-hidden="true" />
                My Queue
              </Button>
            </Link>
          )}
        </div>
      </div>

      {feedback.message && <Alert variant={feedback.type}>{feedback.message}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}

      <div className="card sq-panel">
        <form
          className="sq-toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            loadServices();
          }}
        >
          <div className="sq-toolbar__search">
            <Input
              label="Search services"
              placeholder="Search by service name or code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div style={{ minWidth: 220 }}>
            <label
              htmlFor="public-org-filter"
              className="sq-field__label"
              style={{ display: 'block', marginBottom: 'var(--space-2)' }}
            >
              Organization
            </label>
            <select
              id="public-org-filter"
              className="sq-select"
              value={orgFilter}
              onChange={(e) => setOrgFilter(e.target.value)}
            >
              <option value="">All organizations</option>
              {organizations.map((org) => (
                <option key={org._id} value={org._id}>
                  {org.name}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" variant="secondary" size="md">
            <Search size={15} aria-hidden="true" />
            Filter
          </Button>
        </form>
      </div>

      {loading ? (
        <Loading label="Loading available services..." size="lg" fullPage />
      ) : services.length === 0 ? (
        <div className="card sq-empty">
          <Ticket size={28} aria-hidden="true" />
          <p className="sq-empty__title">No services available</p>
          <p>No active services matched your search criteria.</p>
        </div>
      ) : (
        <div className="sq-service-grid">
          {services.map((svc) => {
            const isOpen = svc.queue?.status === 'OPEN';
            const isPaused = svc.queue?.status === 'PAUSED';
            const isClosed = svc.queue?.status === 'CLOSED';
            const isJoining = joiningId === svc._id;
            const cap = svc.capacity;
            const hasCapacity = cap ? cap.remainingCapacity > 0 : true;
            const canJoinQueue = isOpen && hasCapacity;

            return (
              <article key={svc._id} className="card sq-service-card">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                  <div className="sq-service-card__top">
                    <div>
                      <h2 className="sq-service-card__title">{svc.name}</h2>
                      <p className="sq-table__sub"><code>{svc.serviceCode}</code></p>
                    </div>
                    <StatusBadge status={svc.queue?.status || 'NOT_OPEN'} />
                  </div>

                  {svc.description && (
                    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)' }}>
                      {svc.description}
                    </p>
                  )}

                  <div className="sq-service-card__meta">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Building2 size={14} aria-hidden="true" />
                      {svc.organization?.name}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <GitBranch size={14} aria-hidden="true" />
                      {svc.branch?.name} ({svc.branch?.city})
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Layers size={14} aria-hidden="true" />
                      {svc.department?.name}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Clock size={14} aria-hidden="true" />
                      Est. {svc.estimatedDuration} min
                      {svc.price !== null && svc.price !== undefined
                        ? ` · Fee: ${svc.price.toFixed(2)}`
                        : ''}
                    </span>
                    {cap && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: hasCapacity ? 'var(--color-navy)' : 'var(--color-danger)' }}>
                        <Ticket size={14} aria-hidden="true" />
                        Capacity: <strong>{cap.remainingCapacity}</strong>/{cap.totalCapacity} left (Appts: {cap.appointmentsBooked}, Walk-ins: {cap.walkInsJoined})
                      </span>
                    )}
                  </div>
                </div>

                <div className="sq-service-card__footer" style={{ flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-secondary)', fontWeight: 600 }}>
                    {isOpen
                      ? hasCapacity
                        ? `${svc.queue.waitingCount} waiting`
                        : 'Daily capacity exhausted'
                      : isPaused
                      ? 'Queue paused'
                      : isClosed
                      ? 'Closed for today'
                      : 'Not open yet'}
                  </span>
                  <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                    {svc.appointments?.isAcceptingAppointments !== false && (
                      <Link to={`/appointments/book?serviceId=${svc._id}`}>
                        <Button variant="accent" size="sm">
                          Book Appointment
                        </Button>
                      </Link>
                    )}
                    <Button
                      variant={canJoinQueue ? 'primary' : 'secondary'}
                      size="sm"
                      disabled={!canJoinQueue || isJoining}
                      onClick={() => handleJoin(svc)}
                    >
                      {isJoining ? (
                        <Loading label="Joining..." size="sm" />
                      ) : !hasCapacity ? (
                        'Capacity Full'
                      ) : isOpen ? (
                        isAuthenticated ? 'Join Queue' : 'Sign in to Join'
                      ) : (
                        'Unavailable'
                      )}
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={Boolean(joinedTicket)}
        onClose={() => setJoinedTicket(null)}
        title="Queue Token Issued"
        subtitle="Save your token number and track your position from My Queue."
        size="sm"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div className="sq-token-display sq-token-display--hero">
            {joinedTicket?.tokenNumber}
          </div>
          <div className="sq-ticket-stats">
            <div className="sq-ticket-stat">
              <p className="sq-ticket-stat__label">Position</p>
              <p className="sq-ticket-stat__value">#{joinedTicket?.position ?? '—'}</p>
            </div>
            <div className="sq-ticket-stat">
              <p className="sq-ticket-stat__label">Customers Ahead</p>
              <p className="sq-ticket-stat__value">{joinedTicket?.customersAhead ?? 0}</p>
            </div>
          </div>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)' }}>
            <strong>{joinedTicket?.service?.name}</strong> at {joinedTicket?.branch?.name} (
            {joinedTicket?.organization?.name}).
          </p>
          <div className="sq-modal-actions" style={{ marginTop: 0 }}>
            <Button variant="secondary" size="sm" onClick={() => setJoinedTicket(null)}>
              Close
            </Button>
            <Link to="/my-queue">
              <Button variant="primary" size="sm">
                View My Queue
              </Button>
            </Link>
          </div>
        </div>
      </Modal>
    </div>
  );
}
