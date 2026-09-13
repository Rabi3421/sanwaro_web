import type { ClockTime, Weekday } from '@/types/partner';

export const WEEKDAYS: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

export const WEEKDAY_LABELS: Record<Weekday, { short: string; long: string }> = {
  mon: { short: 'Mon', long: 'Monday' },
  tue: { short: 'Tue', long: 'Tuesday' },
  wed: { short: 'Wed', long: 'Wednesday' },
  thu: { short: 'Thu', long: 'Thursday' },
  fri: { short: 'Fri', long: 'Friday' },
  sat: { short: 'Sat', long: 'Saturday' },
  sun: { short: 'Sun', long: 'Sunday' },
};

const MS_PER_DAY = 86_400_000;

export function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

/** Start of `date`'s day, shifted by `days`. */
export function addDays(date: Date, days: number): Date {
  const copy = startOfDay(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function dayOffsetBetween(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / MS_PER_DAY);
}

export function isSameDay(a: Date, b: Date): boolean {
  return dayOffsetBetween(a, b) === 0;
}

/** Local calendar date as "YYYY-MM-DD". */
export function dateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function weekdayOf(date: Date): Weekday {
  return WEEKDAYS[(date.getDay() + 6) % 7];
}

/** Monday of the week containing `date`. */
export function startOfWeek(date: Date): Date {
  return addDays(date, -((date.getDay() + 6) % 7));
}

/** "10:30" → 630 */
export function toMinutes(time: ClockTime): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** 630 → "10:30" */
export function fromMinutes(total: number): ClockTime {
  const hours = String(Math.floor(total / 60)).padStart(2, '0');
  const minutes = String(total % 60).padStart(2, '0');
  return `${hours}:${minutes}`;
}

/** "14:30" → "2:30 PM" */
export function formatTime(time: ClockTime): string {
  const [hours, minutes] = time.split(':').map(Number);
  const suffix = hours >= 12 ? 'PM' : 'AM';
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

const dateFormats = {
  short: new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }),
  medium: new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }),
  long: new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }),
  monthYear: new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }),
};

export type DateStyle = keyof typeof dateFormats;

export function formatDate(date: Date, style: DateStyle = 'medium'): string {
  return dateFormats[style].format(date);
}

/** "Today", "Tomorrow", "Yesterday", otherwise e.g. "Mon, 15 Sept". */
export function formatRelativeDay(dayOffset: number, today: Date): string {
  if (dayOffset === 0) return 'Today';
  if (dayOffset === 1) return 'Tomorrow';
  if (dayOffset === -1) return 'Yesterday';
  return formatDate(addDays(today, dayOffset), 'medium');
}

export function getGreeting(date: Date): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}
