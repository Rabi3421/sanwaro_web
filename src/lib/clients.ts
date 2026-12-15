/**
 * Client segments. A "visit" is a finished appointment or a counter sale. Every client has one
 * stage; VIP and no-show risk are extra flags on top of it.
 */

export const SEG = {
  /** First visit within this many days: New. */
  newDays: 30,
  /** Away longer than this: At risk (2+ visits) or One visit only (1 visit). */
  riskDays: 45,
  /** Away longer than this: Lapsed (2+ visits). */
  lapsedDays: 90,
  /** Regulars and VIPs have at least this many visits. */
  vipMinVisits: 3,
  /** VIP = in the top share of spenders (0.9 = top 10%). */
  vipPercentile: 0.9,
  /** No-show risk: this many no-shows, or 1 when they are at least 30% of bookings. */
  noShowCount: 2,
} as const;

export type Stage = 'NEW' | 'REGULAR' | 'AT_RISK' | 'LAPSED' | 'ONE_TIME' | 'NONE';
export type SegmentKey =
  'all' | 'new' | 'regular' | 'vip' | 'at_risk' | 'lapsed' | 'one_time' | 'no_show' | 'none';

export const SEGMENTS: {
  key: SegmentKey;
  label: string;
  icon: string;
  tone: string;
  rule: string;
}[] = [
  {
    key: 'all',
    label: 'All clients',
    icon: 'UsersIcon',
    tone: 'text-primary-dark',
    rule: 'Everyone with a mobile number',
  },
  {
    key: 'new',
    label: 'New',
    icon: 'SparklesIcon',
    tone: 'text-primary-dark',
    rule: `First visit in the last ${SEG.newDays} days`,
  },
  {
    key: 'regular',
    label: 'Regular',
    icon: 'ArrowPathIcon',
    tone: 'text-success-foreground',
    rule: `2+ visits, last one within ${SEG.riskDays} days`,
  },
  {
    key: 'vip',
    label: 'VIP',
    icon: 'StarIcon',
    tone: 'text-warning-foreground',
    rule: `${SEG.vipMinVisits}+ visits and in your top 10% by spend`,
  },
  {
    key: 'at_risk',
    label: 'At risk',
    icon: 'ExclamationTriangleIcon',
    tone: 'text-warning-foreground',
    rule: `2+ visits, but not seen for ${SEG.riskDays}–${SEG.lapsedDays} days`,
  },
  {
    key: 'lapsed',
    label: 'Lapsed',
    icon: 'MoonIcon',
    tone: 'text-danger-foreground',
    rule: `2+ visits, not seen for over ${SEG.lapsedDays} days`,
  },
  {
    key: 'one_time',
    label: 'One visit only',
    icon: 'HandRaisedIcon',
    tone: 'text-muted-foreground',
    rule: `Came once, not back in ${SEG.riskDays} days`,
  },
  {
    key: 'no_show',
    label: 'No-show risk',
    icon: 'NoSymbolIcon',
    tone: 'text-danger-foreground',
    rule: `${SEG.noShowCount}+ no-shows, or 1 in 3 bookings missed`,
  },
  {
    key: 'none',
    label: 'No visits yet',
    icon: 'UserPlusIcon',
    tone: 'text-muted-foreground',
    rule: 'Added or imported, never visited',
  },
];

export const STAGE_LABEL: Record<Stage, string> = {
  NEW: 'New',
  REGULAR: 'Regular',
  AT_RISK: 'At risk',
  LAPSED: 'Lapsed',
  ONE_TIME: 'One visit only',
  NONE: 'No visits yet',
};

export const STAGE_TONE: Record<Stage, string> = {
  NEW: 'bg-primary-soft text-primary-dark',
  REGULAR: 'bg-success-soft text-success-foreground',
  AT_RISK: 'bg-warning-soft text-warning-foreground',
  LAPSED: 'bg-danger-soft text-danger-foreground',
  ONE_TIME: 'bg-muted text-neutral-foreground',
  NONE: 'bg-muted text-muted-foreground',
};

export const isSegment = (v: unknown): v is SegmentKey => SEGMENTS.some((s) => s.key === v);

/** A short, friendly WhatsApp message to bring a client back. */
export function winBackText(name: string, salon: string, stage: Stage) {
  const first = name.split(' ')[0] || 'there';
  return stage === 'NEW' || stage === 'REGULAR'
    ? `Hi ${first}, thank you for visiting ${salon}! See you again soon.`
    : `Hi ${first}, we miss you at ${salon}! Come in this week, or reply here to book a time that suits you.`;
}
