import { DateTime } from 'luxon';

export function getWorkDate(date, timezone) {
  return DateTime.fromJSDate(date, { zone: 'utc' }).setZone(timezone).toFormat('yyyy-LL-dd');
}

export function getCurrentMonth(timezone) {
  return DateTime.now().setZone(timezone).toFormat('yyyy-LL');
}

export function isValidMonth(month) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return false;
  }
  return DateTime.fromFormat(month, 'yyyy-LL').isValid;
}

export function getMonthPrefixRange(month) {
  // workDate is stored as YYYY-MM-DD in APP_TIMEZONE, so string bounds match exact calendar months
  const dt = DateTime.fromFormat(month, 'yyyy-LL');
  const start = dt.startOf('month').toFormat('yyyy-LL-dd');
  const end = dt.endOf('month').toFormat('yyyy-LL-dd');
  return { start, end };
}

export function formatDuration(totalSeconds) {
  const safeSeconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const totalMinutes = Math.floor(safeSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}h ${String(minutes).padStart(2, '0')}m`;
}
