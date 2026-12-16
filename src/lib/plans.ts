/**
 * Sanwaro’s plans for salons: a 30-day Pro trial, then Basic (run the salon) or Pro (grow it).
 * One place for prices, limits and what each plan includes. Shared by the server (which decides)
 * and the pages (which show it). Change limits here; bump PLAN_VERSION when terms change.
 */

export type PlanKey = 'BASIC' | 'PRO';
export type SubState = 'TRIAL' | 'ACTIVE' | 'GRACE' | 'EXPIRED';

export const PLAN_VERSION = 1;
export const TRIAL_DAYS = 30;
export const GRACE_DAYS = 3;
const DAY = 864e5;

export interface PlanRules {
  key: PlanKey;
  name: string;
  tagline: string;
  monthly: number; // rupees
  yearly: number;
  /** Most team members (owner not counted). */
  maxStaff: number;
  /** Which access levels can be given: STAFF = service staff, RECEPTION = front desk. */
  staffAccess: ('STAFF' | 'RECEPTION')[];
  /** Days of history in reports, billing and exports; null = everything kept. */
  historyDays: number | null;
}

export const PLANS: Record<PlanKey, PlanRules> = {
  BASIC: {
    key: 'BASIC',
    name: 'Basic',
    tagline: 'Run your salon',
    monthly: 100,
    yearly: 1000,
    maxStaff: 5,
    staffAccess: ['STAFF'],
    historyDays: 7,
  },
  PRO: {
    key: 'PRO',
    name: 'Pro',
    tagline: 'Grow your salon',
    monthly: 200,
    yearly: 2000,
    maxStaff: 20,
    staffAccess: ['STAFF', 'RECEPTION'],
    historyDays: null,
  },
};

/** What each plan includes, for the comparison table. `decide` = to be settled in Phase 2. */
export const FEATURES: {
  label: string;
  basic: string | boolean;
  pro: string | boolean;
  decide?: boolean;
}[] = [
  { label: 'Owner dashboard and public salon page', basic: true, pro: true },
  { label: 'Online bookings, walk-ins and live queue', basic: true, pro: true },
  { label: 'Calendar and billing (POS)', basic: true, pro: true },
  { label: 'Services, prices and opening hours', basic: true, pro: true },
  { label: 'Customers get the same booking and queue experience', basic: true, pro: true },
  { label: 'Service staff: barbers, stylists, beauticians…', basic: 'Up to 5', pro: 'Up to 20' },
  { label: 'Front desk and manager accounts', basic: false, pro: true },
  { label: 'Reports, billing history and exports', basic: 'Last 7 days', pro: 'Whole history' },
  {
    label: 'Packages, memberships, offers, loyalty, WhatsApp marketing',
    basic: 'To decide',
    pro: true,
    decide: true,
  },
];

export interface SubscriptionRow {
  trialStartedAt: Date | string;
  trialEndsAt: Date | string;
  plan: PlanKey | null;
  billingCycle: 'MONTHLY' | 'YEARLY' | null;
  paidUntil: Date | string | null;
  pendingPlan: PlanKey | null;
}

export interface SubStatus {
  state: SubState;
  /** Plan whose features the salon has right now; trial = Pro; null when expired. */
  access: PlanKey | null;
  /** The plan they pay for, if any. */
  paidPlan: PlanKey | null;
  /** When the current trial or paid term ends (grace starts). */
  endsAt: string;
  /** When access stops, after grace. */
  graceEndsAt: string;
  /** Whole days left in the current trial or term (0 on the last day). */
  daysLeft: number;
  /** Days left of grace, while in grace. */
  graceDaysLeft: number;
  /** Share of the trial or term used, 0–1. */
  used: number;
  trialEndsAt: string;
}

const t = (d: Date | string) => new Date(d).getTime();

/**
 * The salon’s state from its dates and the server’s clock. A paid term that is running wins;
 * otherwise the trial; then GRACE_DAYS of grace after whichever ended last; then expired.
 */
export function subStatus(s: SubscriptionRow, now = Date.now()): SubStatus {
  const trialStart = t(s.trialStartedAt);
  const trialEnd = t(s.trialEndsAt);
  const paidEnd = s.paidUntil ? t(s.paidUntil) : null;
  // Paying early keeps the rest of the trial: the paid term starts when the trial ends.
  const inTrial = now < trialEnd;
  const paidRunning = !inTrial && paidEnd !== null && now < paidEnd;
  const end = inTrial ? trialEnd : paidRunning ? paidEnd! : Math.max(trialEnd, paidEnd ?? 0);
  const graceEnd = end + GRACE_DAYS * DAY;
  const term = (s.billingCycle === 'YEARLY' ? 365 : 30) * DAY;
  const start = inTrial
    ? trialStart
    : paidRunning
      ? Math.max(trialEnd, paidEnd! - term)
      : end - term;
  const state: SubState = inTrial
    ? 'TRIAL'
    : paidRunning
      ? 'ACTIVE'
      : now < graceEnd
        ? 'GRACE'
        : 'EXPIRED';
  const lastPaid = paidEnd !== null && paidEnd >= trialEnd ? s.plan : null;
  const access: PlanKey | null =
    state === 'ACTIVE'
      ? s.plan
      : state === 'TRIAL'
        ? 'PRO'
        : state === 'GRACE'
          ? (lastPaid ?? 'PRO')
          : null;
  return {
    state,
    access,
    paidPlan: s.plan,
    endsAt: new Date(end).toISOString(),
    graceEndsAt: new Date(graceEnd).toISOString(),
    daysLeft: Math.max(0, Math.ceil((end - now) / DAY)),
    graceDaysLeft: state === 'GRACE' ? Math.max(0, Math.ceil((graceEnd - now) / DAY)) : 0,
    used: Math.min(1, Math.max(0, (now - start) / Math.max(1, end - start))),
    trialEndsAt: new Date(trialEnd).toISOString(),
  };
}

/** Short label for the top bar, e.g. "Pro trial · 18 days left". */
export function statusLabel(s: SubStatus): { text: string; tone: 'ok' | 'warn' | 'bad' } {
  const days = (n: number) => (n === 1 ? '1 day' : `${n} days`);
  if (s.state === 'TRIAL')
    return {
      text: `Pro trial · ${s.daysLeft <= 0 ? 'ends today' : `${days(s.daysLeft)} left`}`,
      tone: s.daysLeft <= 7 ? 'warn' : 'ok',
    };
  if (s.state === 'ACTIVE')
    return {
      text: `${PLANS[s.paidPlan!].name} · ${s.daysLeft <= 7 ? `renews in ${days(s.daysLeft)}` : 'active'}`,
      tone: s.daysLeft <= 7 ? 'warn' : 'ok',
    };
  if (s.state === 'GRACE')
    return { text: `Payment due · ${days(s.graceDaysLeft)} to go`, tone: 'bad' };
  return { text: 'Plan expired', tone: 'bad' };
}
