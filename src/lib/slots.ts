/**
 * Booking slots. Pure code (server and browser). All times are India time (UTC+05:30,
 * no daylight saving), so a fixed offset is safe.
 */

export const SLOT_STEP_MIN = 15;
/** Earliest booking is this many minutes from now. */
export const LEAD_MIN = 30;
/** How many days ahead customers can book, today included. */
export const DAYS_AHEAD = 7;
export const RADIUS_KM = 50;

const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

/** Today's date in India, "YYYY-MM-DD". */
export function istToday(now = Date.now()): string {
  return new Date(now + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** The instant of a wall-clock time in India on a date. */
export function istInstant(date: string, minutes: number): number {
  return Date.parse(`${date}T00:00:00Z`) - IST_OFFSET_MS + minutes * 60_000;
}

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
}

export function minutesLabel(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** Day of week (0 = Sunday) of a date. */
export function weekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** The next DAYS_AHEAD dates with whether the salon is open. */
export function bookingDays(weeklyOff: number[], now = Date.now()) {
  const today = istToday(now);
  return Array.from({ length: DAYS_AHEAD }, (_, i) => {
    const date = addDays(today, i);
    return { date, closed: weeklyOff.includes(weekday(date)), isToday: i === 0 };
  });
}

export interface BusyTime {
  staffId: string;
  /** epoch ms */
  start: number;
  end: number;
  /** Not a booking: outside their hours or time off. */
  off?: boolean;
}

export interface Slot {
  /** Minutes after midnight, India time. */
  minutes: number;
  label: string;
  /** Stylists free for the whole visit at this time. */
  free: string[];
}

/**
 * Start times on `date` where at least one of `stylistIds` is free for `durationMin`,
 * inside opening hours and at least LEAD_MIN from now.
 */
export function buildSlots(input: {
  date: string;
  opensAt: string;
  closesAt: string;
  weeklyOff: number[];
  durationMin: number;
  stylistIds: string[];
  busy: BusyTime[];
  now?: number;
}): Slot[] {
  const now = input.now ?? Date.now();
  if (input.weeklyOff.includes(weekday(input.date)) || input.stylistIds.length === 0) return [];
  const open = toMinutes(input.opensAt);
  const close = toMinutes(input.closesAt);
  const earliest = now + LEAD_MIN * 60_000;
  const slots: Slot[] = [];
  // First slot on the step grid at or after opening.
  for (
    let m = Math.ceil(open / SLOT_STEP_MIN) * SLOT_STEP_MIN;
    m + input.durationMin <= close;
    m += SLOT_STEP_MIN
  ) {
    const start = istInstant(input.date, m);
    if (start < earliest) continue;
    const end = start + input.durationMin * 60_000;
    const free = input.stylistIds.filter(
      (id) => !input.busy.some((b) => b.staffId === id && b.start < end && b.end > start)
    );
    if (free.length > 0) slots.push({ minutes: m, label: minutesLabel(m), free });
  }
  return slots;
}

export function partOfDay(minutes: number): 'Morning' | 'Afternoon' | 'Evening' {
  return minutes < 12 * 60 ? 'Morning' : minutes < 17 * 60 ? 'Afternoon' : 'Evening';
}

/** "Mon 8 Dec" for a date. */
export function shortDay(date: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}

/** Is a salon open at this moment (India time)? */
export function openNow(opensAt: string, closesAt: string, weeklyOff: number[], now = Date.now()) {
  const today = istToday(now);
  if (weeklyOff.includes(weekday(today))) return false;
  const mins = Math.floor((now + IST_OFFSET_MS - Date.parse(`${today}T00:00:00Z`)) / 60_000);
  return mins >= toMinutes(opensAt) && mins < toMinutes(closesAt);
}
