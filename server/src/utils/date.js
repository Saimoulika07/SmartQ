import { DEFAULT_BUSINESS_TIMEZONE } from './constants.js';

export const isValidTimezone = (value) => {
  if (typeof value !== 'string' || value.trim() === '') return false;
  try {
    Intl.DateTimeFormat('en-CA', { timeZone: value.trim() });
    return true;
  } catch {
    return false;
  }
};

export const getOrganizationTimezone = (organization) => {
  const candidate =
    typeof organization === 'string' ? organization : organization?.timezone;
  return isValidTimezone(candidate) ? candidate.trim() : DEFAULT_BUSINESS_TIMEZONE;
};

/**
 * Formats a Date into `YYYY-MM-DD` in the given IANA timezone (defaults to Asia/Kolkata).
 */
export const getBusinessDateForTimezone = (
  timezone = DEFAULT_BUSINESS_TIMEZONE,
  date = new Date()
) => {
  const safeTimezone = isValidTimezone(timezone) ? timezone.trim() : DEFAULT_BUSINESS_TIMEZONE;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTimezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;

  return `${year}-${month}-${day}`;
};

export const addDaysToDateString = (dateStr, days) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
};

export const getWeekdayForDateString = (dateStr) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

export const timeStringToMinutes = (timeStr) => {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
};

export const minutesToTimeString = (totalMinutes) => {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

/**
 * Converts a local `YYYY-MM-DD` + `HH:MM` in the given IANA timezone to a UTC Date.
 */
export const zonedDateTimeToUtc = (
  dateStr,
  timeStr,
  timezone = DEFAULT_BUSINESS_TIMEZONE
) => {
  const safeTz = isValidTimezone(timezone) ? timezone.trim() : DEFAULT_BUSINESS_TIMEZONE;
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  const utcGuess = new Date(Date.UTC(y, m - 1, d, hh, mm, 0));

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(utcGuess);

  const get = (type) => Number(parts.find((p) => p.type === type)?.value || 0);
  const tzAsUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour') === 24 ? 0 : get('hour'),
    get('minute'),
    get('second')
  );
  const offsetMs = tzAsUtc - utcGuess.getTime();
  return new Date(utcGuess.getTime() - offsetMs);
};
