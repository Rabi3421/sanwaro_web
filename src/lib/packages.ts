/** Packages and memberships: words and small helpers shared by the server, POS and pages. */

export type PlanKind = 'PACKAGE' | 'MEMBERSHIP';
export type HoldingState = 'ACTIVE' | 'EXPIRED' | 'USED_UP' | 'CANCELLED';
export type BenefitUse = 'SESSION' | 'DISCOUNT';

export const PLAN_WORDS: Record<
  PlanKind,
  { one: string; many: string; icon: string; path: string; pitch: string }
> = {
  PACKAGE: {
    one: 'package',
    many: 'Packages',
    icon: 'CubeIcon',
    path: '/partner/dashboard/packages',
    pitch:
      'Bundles of sessions paid upfront, like “6 haircuts for ₹1,500”. Clients use a session on each visit at the POS.',
  },
  MEMBERSHIP: {
    one: 'membership',
    many: 'Memberships',
    icon: 'IdentificationIcon',
    path: '/partner/dashboard/memberships',
    pitch:
      'Paid for a period, with % off services and products and optional free sessions. The POS takes the discount off by itself.',
  },
};

/** Validity choices in the plan form; any number of days also works. */
export const VALIDITY_PRESETS = [
  { days: 30, label: '1 month' },
  { days: 90, label: '3 months' },
  { days: 180, label: '6 months' },
  { days: 365, label: '1 year' },
] as const;

export function validityLabel(days: number | null) {
  if (days === null) return 'No expiry';
  const preset = VALIDITY_PRESETS.find((p) => p.days === days);
  if (preset) return preset.label;
  return days === 1 ? '1 day' : `${days} days`;
}

export const HOLDING_STATE: Record<HoldingState, { label: string; tone: string }> = {
  ACTIVE: { label: 'Active', tone: 'bg-success-soft text-success-foreground' },
  EXPIRED: { label: 'Expired', tone: 'bg-muted text-muted-foreground' },
  USED_UP: { label: 'Used up', tone: 'bg-primary-soft text-primary-dark' },
  CANCELLED: { label: 'Cancelled', tone: 'bg-danger-soft text-danger-foreground' },
};

/** What a client saves against paying for each session separately, as a whole %. */
export function savingPct(price: number, worth: number) {
  if (worth <= 0 || price >= worth) return 0;
  return Math.round(((worth - price) * 100) / worth);
}

/** The member discount on a line, in whole rupees. */
export const memberDiscount = (gross: number, pct: number) =>
  Math.min(gross, Math.round((gross * pct) / 100));

export function daysLeft(expiresAt: string | Date | null, now = Date.now()) {
  if (!expiresAt) return null;
  return Math.ceil((new Date(expiresAt).getTime() - now) / 86_400_000);
}
