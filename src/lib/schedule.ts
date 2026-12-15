/** Working hours and time off: labels and formatting shared by the server and the pages. */

export type TimeOffKind = 'LEAVE' | 'SICK' | 'PERSONAL' | 'OTHER';
export type TimeOffStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export const TIME_OFF_KINDS: { value: TimeOffKind; label: string }[] = [
  { value: 'LEAVE', label: 'Leave' },
  { value: 'SICK', label: 'Sick' },
  { value: 'PERSONAL', label: 'Personal' },
  { value: 'OTHER', label: 'Other' },
];
export const kindLabel = (k: string) => TIME_OFF_KINDS.find((x) => x.value === k)?.label ?? k;

export const TIME_OFF_STATUS: Record<TimeOffStatus, { label: string; tone: string }> = {
  PENDING: { label: 'Waiting for approval', tone: 'bg-warning-soft text-warning-foreground' },
  APPROVED: { label: 'Approved', tone: 'bg-success-soft text-success-foreground' },
  REJECTED: { label: 'Not approved', tone: 'bg-danger-soft text-danger-foreground' },
  CANCELLED: { label: 'Cancelled', tone: 'bg-muted text-muted-foreground' },
};

/** Sunday first, like Date.getDay(). */
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** Monday first, the way salons think of the week. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export interface DayHours {
  weekday: number;
  start: string; // HH:MM
  end: string;
}

const IST = { timeZone: 'Asia/Kolkata' } as const;
const dayFmt = (d: Date) =>
  new Date(d).toLocaleDateString('en-IN', {
    ...IST,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
const timeFmt = (d: Date) =>
  new Date(d).toLocaleTimeString('en-IN', { ...IST, hour: 'numeric', minute: '2-digit' });

/** "Mon 22 Dec – Wed 24 Dec" or "Mon 22 Dec, 2:00 pm – 5:00 pm". */
export function rangeLabel(r: { startsAt: Date | string; endsAt: Date | string; allDay: boolean }) {
  const s = new Date(r.startsAt);
  const e = new Date(r.endsAt);
  if (!r.allDay) return `${dayFmt(s)}, ${timeFmt(s)} – ${timeFmt(e)}`;
  const lastDay = new Date(e.getTime() - 1);
  return dayFmt(s) === dayFmt(lastDay) ? dayFmt(s) : `${dayFmt(s)} – ${dayFmt(lastDay)}`;
}

/** "10:00" → "10 am", "14:30" → "2:30 pm" */
export function hhmmLabel(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h < 12 ? 'am' : 'pm';
  const h12 = ((h + 11) % 12) + 1;
  return m ? `${h12}:${String(m).padStart(2, '0')} ${suffix}` : `${h12} ${suffix}`;
}
