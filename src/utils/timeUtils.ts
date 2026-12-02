/**
 * Shared date, time, and calendar preference helpers.
 */

export const parseTimeToMinutes = (timeStr?: string): number => {
  if (!timeStr) return 0;
  const parts = timeStr.trim().split(':');
  const h = parseInt(parts[0] || '0', 10);
  const m = parseInt(parts[1] || '0', 10);
  const safeH = Number.isFinite(h) ? Math.max(0, Math.min(23, h)) : 0;
  const safeM = Number.isFinite(m) ? Math.max(0, Math.min(59, m)) : 0;
  return safeH * 60 + safeM;
};

export const formatMinutesToHHmm = (totalMinutes: number): string => {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

export const addMinutesToHHmm = (timeStr: string, deltaMinutes: number): string => {
  return formatMinutesToHHmm(parseTimeToMinutes(timeStr) + deltaMinutes);
};

export const formatTimeDisplay = (
  hhmm: string,
  timeFormat: '12h' | '24h' = '12h'
): string => {
  if (!hhmm || !hhmm.includes(':')) return hhmm || '';
  const total = parseTimeToMinutes(hhmm);
  const h24 = Math.floor(total / 60);
  const m = total % 60;
  const minStr = String(m).padStart(2, '0');

  if (timeFormat === '24h') {
    return `${String(h24).padStart(2, '0')}:${minStr}`;
  }

  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${minStr} ${period}`;
};

export const parseCalendarDateLocal = (dateStr: string): Date => {
  const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return new Date();
  // Use local noon to avoid DST midnight jumps during day-difference math
  return new Date(y, m - 1, d, 12, 0, 0, 0);
};

export const diffCalendarDays = (earlierDateStr: string, laterDateStr: string): number => {
  const d1 = parseCalendarDateLocal(earlierDateStr);
  const d2 = parseCalendarDateLocal(laterDateStr);
  return Math.round((d2.getTime() - d1.getTime()) / 86400000);
};

export const getWeekStartsOn = (firstDayOfWeek?: 'Monday' | 'Sunday'): 0 | 1 => {
  return firstDayOfWeek === 'Sunday' ? 0 : 1;
};

export const getWeekdayLabels = (firstDayOfWeek?: 'Monday' | 'Sunday'): string[] => {
  return firstDayOfWeek === 'Sunday'
    ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
};

