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

/** Features only Pro has (marketing: help the salon grow). */
export type ProFeature = 'packages' | 'memberships' | 'offers' | 'loyalty' | 'reviews' | 'whatsapp';

export const PRO_FEATURES: Record<ProFeature, { label: string; what: string }> = {
  packages: {
    label: 'Packages',
    what: 'Sell bundles of sessions up front. Sessions clients already bought can still be used.',
  },
  memberships: {
    label: 'Memberships',
    what: 'Members get a discount on every visit. Existing members keep their discount until it ends.',
  },
  offers: {
    label: 'Offers and promo codes',
    what: 'Run discounts and codes, shown on your salon page and applied at billing.',
  },
  loyalty: {
    label: 'Loyalty points',
    what: 'Clients earn points on every bill. On Basic they can still spend points they already have.',
  },
  reviews: {
    label: 'Review replies',
    what: 'Reply to your clients’ ratings. Clients can always rate, and ratings show on your page.',
  },
  whatsapp: {
    label: 'WhatsApp marketing',
    what: 'Campaigns, your own templates, “we miss you” messages and the inbox. Booking confirmations, reminders and receipts work on every plan.',
  },
};

/** Owner pages that only Pro can use, and the feature each belongs to. */
export const PRO_PAGES: Record<string, ProFeature> = {
  '/partner/dashboard/packages': 'packages',
  '/partner/dashboard/memberships': 'memberships',
  '/partner/dashboard/offers': 'offers',
  '/partner/dashboard/loyalty': 'loyalty',
  '/partner/dashboard/reviews': 'reviews',
  '/partner/dashboard/whatsapp/inbox': 'whatsapp',
  '/partner/dashboard/whatsapp/campaigns': 'whatsapp',
  '/partner/dashboard/whatsapp/templates': 'whatsapp',
};

/** Automatic WhatsApp messages that are marketing (Pro); the rest are customer notifications. */
export const PRO_AUTOMATIONS = ['WIN_BACK', 'PLAN_EXPIRY'];

/** What each plan includes, for the comparison table. */
export const FEATURES: { label: string; basic: string | boolean; pro: string | boolean }[] = [
  { label: 'Owner dashboard and public salon page', basic: true, pro: true },
  { label: 'Online bookings, walk-ins and live queue', basic: true, pro: true },
  { label: 'Calendar and billing (POS)', basic: true, pro: true },
  { label: 'Services, products, prices and opening hours', basic: true, pro: true },
  { label: 'Booking confirmations, reminders and receipts on WhatsApp', basic: true, pro: true },
  { label: 'Customers get the same booking and queue experience', basic: true, pro: true },
  { label: 'Service staff: barbers, stylists, beauticians…', basic: 'Up to 5', pro: 'Up to 20' },
  { label: 'Front desk and manager accounts', basic: false, pro: true },
  { label: 'Reports, billing history and exports', basic: 'Last 7 days', pro: 'Whole history' },
  { label: 'Monthly trends and period comparisons', basic: false, pro: true },
  { label: 'Packages and memberships', basic: false, pro: true },
  { label: 'Offers and promo codes', basic: false, pro: true },
  { label: 'Loyalty points', basic: false, pro: true },
  { label: 'Replies to reviews', basic: false, pro: true },
  { label: 'WhatsApp campaigns, templates, inbox and win-back', basic: false, pro: true },
];

export interface SubscriptionRow {
  trialStartedAt: Date | string;
  trialEndsAt: Date | string;
  plan: PlanKey | null;
  billingCycle: 'MONTHLY' | 'YEARLY' | null;
  paidUntil: Date | string | null;
  /** A move down to Basic, from pendingFrom (the end of the Pro term already paid). */
  pendingPlan: PlanKey | null;
  pendingFrom?: Date | string | null;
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
  /** A plan change waiting for its date, e.g. Basic from the end of the Pro term. */
  nextPlan: { plan: PlanKey; from: string } | null;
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
  const switchAt = s.pendingPlan && s.pendingFrom ? t(s.pendingFrom) : null;
  const plan = switchAt !== null && now >= switchAt ? s.pendingPlan : s.plan;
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
  const lastPaid = paidEnd !== null && paidEnd >= trialEnd ? plan : null;
  const access: PlanKey | null =
    state === 'ACTIVE'
      ? plan
      : state === 'TRIAL'
        ? 'PRO'
        : state === 'GRACE'
          ? (lastPaid ?? 'PRO')
          : null;
  return {
    state,
    access,
    paidPlan: plan,
    endsAt: new Date(end).toISOString(),
    graceEndsAt: new Date(graceEnd).toISOString(),
    daysLeft: Math.max(0, Math.ceil((end - now) / DAY)),
    graceDaysLeft: state === 'GRACE' ? Math.max(0, Math.ceil((graceEnd - now) / DAY)) : 0,
    used: Math.min(1, Math.max(0, (now - start) / Math.max(1, end - start))),
    trialEndsAt: new Date(trialEnd).toISOString(),
    nextPlan:
      switchAt !== null && now < switchAt
        ? { plan: s.pendingPlan!, from: new Date(switchAt).toISOString() }
        : null,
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
  if (s.state === 'ACTIVE' && s.nextPlan && s.daysLeft <= 7)
    return {
      text: `${PLANS[s.paidPlan!].name} · ${PLANS[s.nextPlan.plan].name} from ${new Date(s.nextPlan.from).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' })}`,
      tone: 'ok',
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

export type BillingCycle = 'MONTHLY' | 'YEARLY';
export const TERM_DAYS: Record<BillingCycle, number> = { MONTHLY: 30, YEARLY: 365 };
/** How far ahead a salon may pay. */
const MAX_AHEAD_DAYS = 400;

export const planPrice = (plan: PlanKey, cycle: BillingCycle) =>
  cycle === 'YEARLY' ? PLANS[plan].yearly : PLANS[plan].monthly;

export type TermQuote =
  | {
      ok: true;
      plan: PlanKey;
      cycle: BillingCycle;
      amount: number;
      /** When the paid term starts and ends (ISO). */
      start: string;
      end: string;
      kind: 'PLAN_STARTED' | 'RENEWED' | 'DOWNGRADE_SCHEDULED';
    }
  | { ok: false; reason: string; upgrade?: boolean };

const shortDate = (ms: number) =>
  new Date(ms).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

/** The plan in force at the end of what is paid (after any move down). */
const endPlan = (s: SubscriptionRow) => s.pendingPlan ?? s.plan;

/**
 * What paying for `plan` now would buy. Paying during the trial keeps the free days (the term
 * starts when the trial ends); renewing adds to the end of the term already paid; paying in grace
 * carries on from where the last term ended; after that it starts now. Choosing Basic while Pro
 * is paid ahead buys Basic from the end of the Pro term. Choosing Pro while Basic is paid ahead is
 * an upgrade (upgradeQuote).
 */
export function nextTerm(
  s: SubscriptionRow,
  plan: PlanKey,
  cycle: BillingCycle,
  now = Date.now()
): TermQuote {
  const st = subStatus(s, now);
  const paidEnd = s.paidUntil ? t(s.paidUntil) : null;
  const last = endPlan(s);
  const ahead = paidEnd !== null && paidEnd > now && last !== null;
  if (ahead && s.pendingPlan && s.pendingFrom && plan === 'PRO')
    return {
      ok: false,
      reason: `Basic is paid for from ${shortDate(t(s.pendingFrom))}. You can upgrade to Pro once it starts.`,
    };
  if (ahead && last === 'BASIC' && plan === 'PRO')
    return {
      ok: false,
      upgrade: true,
      reason: `You’ve paid for Basic until ${shortDate(paidEnd!)}. Upgrade to Pro for those days first.`,
    };
  const start =
    st.state === 'TRIAL'
      ? Math.max(t(s.trialEndsAt), paidEnd ?? 0)
      : st.state === 'ACTIVE'
        ? paidEnd!
        : st.state === 'GRACE'
          ? t(st.endsAt)
          : now;
  if (start - now > MAX_AHEAD_DAYS * DAY)
    return { ok: false, reason: 'You’ve already paid more than a year ahead.' };
  return {
    ok: true,
    plan,
    cycle,
    amount: planPrice(plan, cycle),
    start: new Date(start).toISOString(),
    end: new Date(start + TERM_DAYS[cycle] * DAY).toISOString(),
    kind:
      ahead && last === 'PRO' && plan === 'BASIC'
        ? 'DOWNGRADE_SCHEDULED'
        : last === plan && st.state !== 'EXPIRED'
          ? 'RENEWED'
          : 'PLAN_STARTED',
  };
}

export type UpgradeQuote =
  | { ok: true; amount: number; days: number; from: string; until: string; cycle: BillingCycle }
  | { ok: false; reason: string };

/**
 * Basic → Pro for the days already paid: the price difference, day by day, for every paid day
 * still to come (from today, or from the end of the trial if it is still running). The paid-until
 * date stays the same.
 */
export function upgradeQuote(s: SubscriptionRow, now = Date.now()): UpgradeQuote {
  const paidEnd = s.paidUntil ? t(s.paidUntil) : null;
  if (s.plan !== 'BASIC' || paidEnd === null || paidEnd <= now)
    return { ok: false, reason: 'Upgrading applies to a Basic plan that is paid ahead.' };
  if (s.pendingPlan) return { ok: false, reason: 'A plan change is already waiting.' };
  const cycle: BillingCycle = s.billingCycle ?? 'MONTHLY';
  const from = Math.max(now, t(s.trialEndsAt));
  const days = Math.max(1, Math.ceil((paidEnd - from) / DAY));
  const perDay = (planPrice('PRO', cycle) - planPrice('BASIC', cycle)) / TERM_DAYS[cycle];
  return {
    ok: true,
    amount: Math.max(1, Math.round(perDay * days)),
    days,
    from: new Date(from).toISOString(),
    until: new Date(paidEnd).toISOString(),
    cycle,
  };
}
