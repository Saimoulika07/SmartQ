import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Play, RefreshCw, Ticket } from 'lucide-react';
import { Alert, Button, Loading, StatusBadge } from '../../components/index.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useSocket, useSocketEvent } from '../../context/SocketContext.jsx';
import { queueService } from '../../services/queueService.js';
import { USER_ROLES } from '../../utils/constants.js';
import './QueuePages.css';

export function QueueManagementPage({ basePath = '/organization/queues' }) {
  const { user, refreshUser } = useAuth();
  const { reconnectCount } = useSocket();
  const [data, setData] = useState({ businessDate: '', items: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState({ type: '', message: '' });
  const [openingId, setOpeningId] = useState(null);

  const loadServices = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [result] = await Promise.all([
        queueService.listManagedServices(),
        refreshUser(),
      ]);
      setData(result);
    } catch (err) {
      setError(err.message || 'Unable to load authorized queue services.');
    } finally {
      setLoading(false);
    }
  }, [refreshUser]);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  useEffect(() => {
    if (reconnectCount > 0) loadServices();
  }, [reconnectCount, loadServices]);

  useSocketEvent('queue:updated', () => loadServices());
  useSocketEvent('appointment:updated', () => loadServices());
  useSocketEvent('capacity:updated', () => loadServices());

  const handleOpenSession = async (service) => {
    setOpeningId(service._id);
    setFeedback({ type: '', message: '' });
    try {
      await queueService.openSession({ serviceId: service._id });
      setFeedback({
        type: 'success',
        message: `Queue session opened for ${service.name}.`,
      });
      loadServices();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.message || 'Could not open queue session.',
      });
    } finally {
      setOpeningId(null);
    }
  };

  return (
    <>
      <div className="sq-page-head">
        <div>
          <h1 className="sq-page-head__title">Queue Management</h1>
          <p className="sq-page-head__subtitle">
            Open and manage daily digital queues for <strong>{data.businessDate || 'today'}</strong>.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={loadServices} disabled={loading}>
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </Button>
      </div>

      {feedback.message && <Alert variant={feedback.type}>{feedback.message}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}

      {user?.role === USER_ROLES.STAFF && (
        <div className="card sq-panel">
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)' }}>
            <strong style={{ color: 'var(--color-navy)' }}>Your Authorized Assignments:</strong>{' '}
            Branches:{' '}
            {(user.assignedBranches || []).length > 0
              ? user.assignedBranches.map((b) => (typeof b === 'object' ? b.name : b)).join(', ')
              : 'None'}
            {' · '}Departments:{' '}
            {(user.assignedDepartments || []).length > 0
              ? user.assignedDepartments.map((d) => (typeof d === 'object' ? d.name : d)).join(', ')
              : 'None'}
          </div>
        </div>
      )}

      <div className="card">
        {loading ? (
          <Loading label="Loading queue sessions..." fullPage />
        ) : data.items.length === 0 ? (
          <div className="sq-empty">
            <Ticket size={28} aria-hidden="true" />
            <p className="sq-empty__title">No authorized services found</p>
            <p>
              Active services assigned to your organization/branch/department will appear here.
            </p>
          </div>
        ) : (
          <div className="sq-table-wrap">
            <table className="sq-table">
              <thead>
                <tr>
                  <th>Service</th>
                  <th>Branch / Department</th>
                  <th>Today&apos;s Status</th>
                  <th>Shared Capacity</th>
                  <th>Waiting / Appts</th>
                  <th>Served / Completed</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((svc) => {
                  const session = svc.todaySession;
                  const isOpening = openingId === svc._id;

                  return (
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
                        <StatusBadge status={session?.status || 'NOT_OPEN'} />
                      </td>
                      <td>
                        {svc.capacity ? (
                          <>
                            <strong>{svc.capacity.remainingCapacity}</strong>/{svc.capacity.totalCapacity} left
                            <div className="sq-table__sub">
                              Appts: {svc.capacity.appointmentsBooked} &middot; Walk-ins: {svc.capacity.walkInsJoined}
                            </div>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        <div>{session?.counts?.waiting ?? 0} waiting</div>
                        <div className="sq-table__sub">
                          {svc.appointmentCounts?.checkedIn ?? 0} checked-in
                        </div>
                      </td>
                      <td>{session?.counts?.completed ?? 0}</td>
                      <td>
                        <div className="sq-table__actions">
                          {session ? (
                            <Link to={`${basePath}/${session._id}`}>
                              <Button variant="primary" size="sm">
                                Manage Queue
                                <ArrowRight size={14} aria-hidden="true" />
                              </Button>
                            </Link>
                          ) : (
                            <Button
                              variant="accent"
                              size="sm"
                              disabled={isOpening}
                              onClick={() => handleOpenSession(svc)}
                            >
                              {isOpening ? (
                                <Loading label="Opening..." size="sm" />
                              ) : (
                                <>
                                  <Play size={14} aria-hidden="true" />
                                  Open Queue
                                </>
                              )}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
