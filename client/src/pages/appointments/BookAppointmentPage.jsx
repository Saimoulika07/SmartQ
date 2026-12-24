import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Calendar, CheckCircle2, Clock, RefreshCw } from 'lucide-react';
import { Alert, Button, Input, Loading, StatusBadge } from '../../components/index.js';
import { useAuth } from '../../hooks/useAuth.js';
import { appointmentService } from '../../services/appointmentService.js';
import { queueService } from '../../services/queueService.js';
import { USER_ROLES } from '../../utils/constants.js';
import '../queue/QueuePages.css';

export function BookAppointmentPage() {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialServiceId = searchParams.get('serviceId') || '';

  const [services, setServices] = useState([]);
  const [organizations, setOrganizations] = useState([]);
  const [loadingServices, setLoadingServices] = useState(true);

  const [orgId, setOrgId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [deptId, setDeptId] = useState('');
  const [serviceId, setServiceId] = useState(initialServiceId);
  const [selectedDate, setSelectedDate] = useState('');

  const [availability, setAvailability] = useState(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [bookedAppt, setBookedAppt] = useState(null);

  useEffect(() => {
    let active = true;
    queueService
      .listPublicServices({ limit: 100 })
      .then((data) => {
        if (!active) return;
        const items = data.items || [];
        setServices(items);
        setOrganizations(data.organizations || []);
        setSelectedDate(data.businessDate || new Date().toISOString().slice(0, 10));

        if (initialServiceId) {
          const match = items.find((s) => s._id === initialServiceId);
          if (match) {
            setOrgId(match.organization?._id || '');
            setBranchId(match.branch?._id || '');
            setDeptId(match.department?._id || '');
            setServiceId(match._id);
          }
        }
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load services.');
      })
      .finally(() => {
        if (active) setLoadingServices(false);
      });
    return () => {
      active = false;
    };
  }, [initialServiceId]);

  const branches = useMemo(() => {
    const map = new Map();
    services
      .filter((s) => !orgId || s.organization?._id === orgId)
      .forEach((s) => {
        if (s.branch?._id) map.set(s.branch._id, s.branch);
      });
    return [...map.values()];
  }, [services, orgId]);

  const departments = useMemo(() => {
    const map = new Map();
    services
      .filter(
        (s) =>
          (!orgId || s.organization?._id === orgId) &&
          (!branchId || s.branch?._id === branchId)
      )
      .forEach((s) => {
        if (s.department?._id) map.set(s.department._id, s.department);
      });
    return [...map.values()];
  }, [services, orgId, branchId]);

  const filteredServices = useMemo(
    () =>
      services.filter(
        (s) =>
          (!orgId || s.organization?._id === orgId) &&
          (!branchId || s.branch?._id === branchId) &&
          (!deptId || s.department?._id === deptId)
      ),
    [services, orgId, branchId, deptId]
  );

  const loadAvailability = useCallback(async () => {
    if (!serviceId || !selectedDate) {
      setAvailability(null);
      return;
    }
    setLoadingSlots(true);
    setError('');
    setSelectedSlot('');
    try {
      const data = await appointmentService.getServiceAvailability(serviceId, selectedDate);
      setAvailability(data);
    } catch (err) {
      setAvailability(null);
      setError(err.message || 'Unable to load appointment slots.');
    } finally {
      setLoadingSlots(false);
    }
  }, [serviceId, selectedDate]);

  useEffect(() => {
    loadAvailability();
  }, [loadAvailability]);

  const handleConfirmBooking = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate('/login', { state: { from: { pathname: `/appointments/book?serviceId=${serviceId}` } } });
      return;
    }
    if (user?.role !== USER_ROLES.CUSTOMER) {
      setError('Only customer accounts can book appointments.');
      return;
    }
    if (!serviceId || !selectedDate || !selectedSlot) {
      setError('Please select a service, date, and available time slot.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const appt = await appointmentService.bookAppointment({
        serviceId,
        appointmentDate: selectedDate,
        startTime: selectedSlot,
        notes,
      });
      setBookedAppt(appt);
      setSelectedSlot('');
      setNotes('');
      loadAvailability();
    } catch (err) {
      setError(err.message || 'Could not complete appointment booking.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingServices) {
    return (
      <div className="container sq-queue-page">
        <Loading label="Loading appointment services..." fullPage />
      </div>
    );
  }

  return (
    <div className="container sq-queue-page">
      <div className="sq-page-head">
        <div>
          <h1 className="sq-page-head__title">Book an Appointment</h1>
          <p className="sq-page-head__subtitle">
            Select an organization, branch, service, date, and available time slot.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <Link to="/services">
            <Button variant="secondary" size="sm">Back to Services</Button>
          </Link>
          {isAuthenticated && user?.role === USER_ROLES.CUSTOMER && (
            <Link to="/my-appointments">
              <Button variant="primary" size="sm">My Appointments</Button>
            </Link>
          )}
        </div>
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      {bookedAppt && (
        <div className="card sq-panel" style={{ borderColor: 'var(--color-teal)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', color: 'var(--color-teal-hover)' }}>
            <CheckCircle2 size={20} aria-hidden="true" />
            <h2 style={{ fontSize: 'var(--text-lg)' }}>Appointment Confirmed</h2>
          </div>
          <p style={{ marginTop: 'var(--space-2)' }}>
            Reference: <strong style={{ fontSize: 'var(--text-lg)', color: 'var(--color-navy)' }}>{bookedAppt.appointmentReference}</strong>
          </p>
          <p style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--text-sm)', marginTop: 'var(--space-1)' }}>
            {bookedAppt.service?.name} &middot; {bookedAppt.branch?.name} &middot; {bookedAppt.appointmentDate} at {bookedAppt.startTime}–{bookedAppt.endTime}
          </p>
          <div style={{ marginTop: 'var(--space-3)' }}>
            <Link to="/my-appointments">
              <Button variant="primary" size="sm">View My Appointments</Button>
            </Link>
          </div>
        </div>
      )}

      <div className="card sq-panel">
        <div className="sq-form-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-3)' }}>
          <div className="sq-field">
            <label className="sq-label" htmlFor="appt-org">Organization</label>
            <select
              id="appt-org"
              className="sq-select"
              value={orgId}
              onChange={(e) => {
                setOrgId(e.target.value);
                setBranchId('');
                setDeptId('');
                setServiceId('');
              }}
            >
              <option value="">All Organizations</option>
              {organizations.map((o) => (
                <option key={o._id} value={o._id}>{o.name}</option>
              ))}
            </select>
          </div>

          <div className="sq-field">
            <label className="sq-label" htmlFor="appt-branch">Branch</label>
            <select
              id="appt-branch"
              className="sq-select"
              value={branchId}
              onChange={(e) => {
                setBranchId(e.target.value);
                setDeptId('');
                setServiceId('');
              }}
            >
              <option value="">All Branches</option>
              {branches.map((b) => (
                <option key={b._id} value={b._id}>{b.name}</option>
              ))}
            </select>
          </div>

          <div className="sq-field">
            <label className="sq-label" htmlFor="appt-dept">Department</label>
            <select
              id="appt-dept"
              className="sq-select"
              value={deptId}
              onChange={(e) => {
                setDeptId(e.target.value);
                setServiceId('');
              }}
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d._id} value={d._id}>{d.name}</option>
              ))}
            </select>
          </div>

          <div className="sq-field">
            <label className="sq-label" htmlFor="appt-service">Service</label>
            <select
              id="appt-service"
              className="sq-select"
              value={serviceId}
              onChange={(e) => setServiceId(e.target.value)}
            >
              <option value="">Select a service...</option>
              {filteredServices.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name} ({s.branch?.name})
                </option>
              ))}
            </select>
          </div>

          <div className="sq-field">
            <label className="sq-label" htmlFor="appt-date">Appointment Date</label>
            <input
              id="appt-date"
              type="date"
              className="sq-input"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>
        </div>
      </div>

      {serviceId && (
        <div className="card sq-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <div>
              <h2 style={{ fontSize: 'var(--text-lg)' }}>
                <Calendar size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} aria-hidden="true" />
                Available Time Slots ({selectedDate})
              </h2>
              {availability?.dailyCapacity && (
                <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)', marginTop: 4 }}>
                  Shared Daily Capacity: <strong>{availability.dailyCapacity.remainingCapacity}</strong> remaining of{' '}
                  <strong>{availability.dailyCapacity.totalCapacity}</strong> (Booked: {availability.dailyCapacity.appointmentsBooked}, Walk-ins: {availability.dailyCapacity.walkInsJoined})
                </p>
              )}
            </div>
            <Button variant="secondary" size="sm" onClick={loadAvailability} disabled={loadingSlots}>
              <RefreshCw size={14} aria-hidden="true" />
              Refresh Slots
            </Button>
          </div>

          {loadingSlots ? (
            <Loading label="Loading time slots..." />
          ) : !availability?.bookable ? (
            <div style={{ marginTop: 'var(--space-3)' }}>
              <Alert variant="warning">{availability?.reason || 'No slots available for this date.'}</Alert>
            </div>
          ) : availability.slots.length === 0 ? (
            <div style={{ marginTop: 'var(--space-3)' }}>
              <Alert variant="info">No time slots configured for this date.</Alert>
            </div>
          ) : (
            <form onSubmit={handleConfirmBooking} style={{ marginTop: 'var(--space-4)' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 'var(--space-2)' }}>
                {availability.slots.map((slot) => {
                  const isSelected = selectedSlot === slot.startTime;
                  return (
                    <button
                      key={slot.startTime}
                      type="button"
                      disabled={!slot.available}
                      onClick={() => setSelectedSlot(slot.startTime)}
                      className={`card ${isSelected ? 'sq-slot-btn--active' : ''}`}
                      style={{
                        padding: 'var(--space-3)',
                        textAlign: 'left',
                        cursor: slot.available ? 'pointer' : 'not-allowed',
                        opacity: slot.available ? 1 : 0.5,
                        borderColor: isSelected ? 'var(--color-primary)' : 'var(--color-border)',
                        backgroundColor: isSelected ? 'var(--color-light-blue)' : 'var(--color-white)',
                      }}
                    >
                      <div style={{ fontWeight: 600, color: 'var(--color-navy)', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Clock size={14} aria-hidden="true" />
                        {slot.startTime} – {slot.endTime}
                      </div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-secondary)', marginTop: 4 }}>
                        {slot.available
                          ? `${slot.remainingSlotCapacity} slot spot${slot.remainingSlotCapacity === 1 ? '' : 's'} left`
                          : slot.reason || 'Unavailable'}
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedSlot && (
                <div style={{ marginTop: 'var(--space-4)', display: 'grid', gap: 'var(--space-3)', maxWidth: 480 }}>
                  <Input
                    label="Notes (optional)"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Reason for visit or brief note"
                  />
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                    <Button type="submit" variant="primary" disabled={submitting}>
                      {submitting ? 'Booking...' : `Confirm Booking (${selectedSlot})`}
                    </Button>
                    <StatusBadge status="CONFIRMED" label={`Slot ${selectedSlot}`} />
                  </div>
                </div>
              )}
            </form>
          )}
        </div>
      )}
    </div>
  );
}
