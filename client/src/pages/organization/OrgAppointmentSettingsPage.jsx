import { useCallback, useEffect, useState } from 'react';
import { Save, Settings } from 'lucide-react';
import { Alert, Button, Input, Loading } from '../../components/index.js';
import { appointmentService } from '../../services/appointmentService.js';
import { organizationService } from '../../services/organizationService.js';

export function OrgAppointmentSettingsPage() {
  const [policy, setPolicy] = useState(null);
  const [services, setServices] = useState([]);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [schedule, setSchedule] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const loadInitial = useCallback(async () => {
    setLoading(true);
    try {
      const [policyRes, svcRes] = await Promise.all([
        appointmentService.getOrgPolicy(),
        organizationService.listServices({ limit: 100 }),
      ]);
      setPolicy(policyRes.appointmentPolicy);
      const svcList = svcRes.items || [];
      setServices(svcList);
      if (svcList.length > 0) {
        setSelectedServiceId(svcList[0]._id);
      }
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Unable to load settings.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (!selectedServiceId) return;
    appointmentService
      .getServiceSchedule(selectedServiceId)
      .then((res) => setSchedule(res.schedule))
      .catch((err) => setFeedback({ type: 'error', message: err.message || 'Unable to load service schedule.' }));
  }, [selectedServiceId]);

  const handleSavePolicy = async (e) => {
    e.preventDefault();
    setSavingPolicy(true);
    setFeedback({ type: '', message: '' });
    try {
      const res = await appointmentService.updateOrgPolicy(policy);
      setPolicy(res.appointmentPolicy);
      setFeedback({ type: 'success', message: 'Organization appointment policy saved.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to save policy.' });
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    if (!selectedServiceId || !schedule) return;
    setSavingSchedule(true);
    setFeedback({ type: '', message: '' });
    try {
      const saved = await appointmentService.updateServiceSchedule(selectedServiceId, {
        openTime: schedule.openTime,
        closeTime: schedule.closeTime,
        slotDurationMinutes: Number(schedule.slotDurationMinutes),
        maxAppointmentsPerSlot: Number(schedule.maxAppointmentsPerSlot),
        dailyCapacity: Number(schedule.dailyCapacity),
        adminMaxDailyCapacity:
          schedule.adminMaxDailyCapacity === '' || schedule.adminMaxDailyCapacity === null
            ? null
            : Number(schedule.adminMaxDailyCapacity),
        isAcceptingAppointments: Boolean(schedule.isAcceptingAppointments),
        releaseCapacityOnNoShow: Boolean(schedule.releaseCapacityOnNoShow),
      });
      setSchedule(saved);
      setFeedback({ type: 'success', message: 'Service schedule and capacity limits saved.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to save service schedule.' });
    } finally {
      setSavingSchedule(false);
    }
  };

  if (loading || !policy) {
    return <Loading label="Loading appointment settings..." fullPage />;
  }

  return (
    <>
      <div className="sq-page-head">
        <div>
          <h1 className="sq-page-head__title">Appointment Scheduling &amp; Capacity</h1>
          <p className="sq-page-head__subtitle">
            Configure organization-wide appointment defaults and per-service shared capacity limits.
          </p>
        </div>
      </div>

      {feedback.message && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      <form className="card sq-panel" onSubmit={handleSavePolicy}>
        <h2 style={{ fontSize: 'var(--text-lg)', marginBottom: 'var(--space-3)' }}>
          <Settings size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} aria-hidden="true" />
          Organization-Wide Policy Defaults
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-3)' }}>
          <Input
            label="Default Daily Capacity"
            type="number"
            min={1}
            value={policy.defaultDailyCapacity}
            onChange={(e) => setPolicy({ ...policy, defaultDailyCapacity: Number(e.target.value) })}
          />
          <Input
            label="Default Slot Duration (min)"
            type="number"
            min={5}
            value={policy.defaultSlotDurationMinutes}
            onChange={(e) => setPolicy({ ...policy, defaultSlotDurationMinutes: Number(e.target.value) })}
          />
          <Input
            label="Default Max Per Slot"
            type="number"
            min={1}
            value={policy.defaultMaxPerSlot}
            onChange={(e) => setPolicy({ ...policy, defaultMaxPerSlot: Number(e.target.value) })}
          />
          <Input
            label="Advance Booking Window (days)"
            type="number"
            min={1}
            value={policy.advanceBookingDays}
            onChange={(e) => setPolicy({ ...policy, advanceBookingDays: Number(e.target.value) })}
          />
          <Input
            label="Cancellation Deadline (min)"
            type="number"
            min={0}
            value={policy.cancellationDeadlineMinutes}
            onChange={(e) => setPolicy({ ...policy, cancellationDeadlineMinutes: Number(e.target.value) })}
          />
          <Input
            label="Check-In Window Before (min)"
            type="number"
            min={5}
            value={policy.checkInWindowBeforeMinutes}
            onChange={(e) => setPolicy({ ...policy, checkInWindowBeforeMinutes: Number(e.target.value) })}
          />
          <Input
            label="Grace Period (min)"
            type="number"
            min={0}
            value={policy.gracePeriodMinutes}
            onChange={(e) => setPolicy({ ...policy, gracePeriodMinutes: Number(e.target.value) })}
          />
          <Input
            label="Max Consecutive Appts Before Walk-In"
            type="number"
            min={1}
            value={policy.maxConsecutiveAppointmentsBeforeWalkIn}
            onChange={(e) =>
              setPolicy({ ...policy, maxConsecutiveAppointmentsBeforeWalkIn: Number(e.target.value) })
            }
          />
        </div>
        <div style={{ marginTop: 'var(--space-3)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 'var(--text-sm)' }}>
            <input
              type="checkbox"
              checked={Boolean(policy.releaseCapacityOnNoShow)}
              onChange={(e) => setPolicy({ ...policy, releaseCapacityOnNoShow: e.target.checked })}
            />
            Release capacity when marked No-Show
          </label>
          <Button type="submit" variant="primary" size="sm" disabled={savingPolicy}>
            <Save size={14} aria-hidden="true" />
            {savingPolicy ? 'Saving...' : 'Save Organization Policy'}
          </Button>
        </div>
      </form>

      {services.length > 0 && schedule && (
        <form className="card sq-panel" onSubmit={handleSaveSchedule}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
            <h2 style={{ fontSize: 'var(--text-lg)' }}>Service Schedule &amp; Capacity</h2>
            <select
              className="sq-select"
              style={{ maxWidth: 320 }}
              value={selectedServiceId}
              onChange={(e) => setSelectedServiceId(e.target.value)}
            >
              {services.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name} ({s.branch?.name})
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 'var(--space-3)' }}>
            <Input
              label="Open Time (HH:MM)"
              value={schedule.openTime}
              onChange={(e) => setSchedule({ ...schedule, openTime: e.target.value })}
            />
            <Input
              label="Close Time (HH:MM)"
              value={schedule.closeTime}
              onChange={(e) => setSchedule({ ...schedule, closeTime: e.target.value })}
            />
            <Input
              label="Slot Duration (min)"
              type="number"
              min={5}
              value={schedule.slotDurationMinutes}
              onChange={(e) => setSchedule({ ...schedule, slotDurationMinutes: e.target.value })}
            />
            <Input
              label="Max Appointments / Slot"
              type="number"
              min={1}
              value={schedule.maxAppointmentsPerSlot}
              onChange={(e) => setSchedule({ ...schedule, maxAppointmentsPerSlot: e.target.value })}
            />
            <Input
              label="Daily Shared Capacity"
              type="number"
              min={1}
              value={schedule.dailyCapacity}
              onChange={(e) => setSchedule({ ...schedule, dailyCapacity: e.target.value })}
            />
            <Input
              label="Staff Capacity Ceiling (optional)"
              type="number"
              min={1}
              value={schedule.adminMaxDailyCapacity ?? ''}
              onChange={(e) =>
                setSchedule({
                  ...schedule,
                  adminMaxDailyCapacity: e.target.value === '' ? null : e.target.value,
                })
              }
            />
          </div>

          <div style={{ marginTop: 'var(--space-3)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 'var(--text-sm)' }}>
              <input
                type="checkbox"
                checked={Boolean(schedule.isAcceptingAppointments)}
                onChange={(e) => setSchedule({ ...schedule, isAcceptingAppointments: e.target.checked })}
              />
              Accepting online appointments
            </label>
            <Button type="submit" variant="accent" size="sm" disabled={savingSchedule}>
              <Save size={14} aria-hidden="true" />
              {savingSchedule ? 'Saving...' : 'Save Service Schedule'}
            </Button>
          </div>
        </form>
      )}
    </>
  );
}
