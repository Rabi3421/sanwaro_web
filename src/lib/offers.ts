/** Offers and promo codes: rules shared by the server, the POS preview and the pages. */

export type OfferKind = 'PERCENT' | 'FLAT';
export type OfferScope = 'ALL' | 'SERVICES' | 'PRODUCTS' | 'SOME_SERVICES';
export type OfferState = 'LIVE' | 'SCHEDULED' | 'ENDED' | 'PAUSED' | 'USED_UP';

export const OFFER_SCOPES: { value: OfferScope; label: string }[] = [
  { value: 'ALL', label: 'Whole bill' },
  { value: 'SERVICES', label: 'Services only' },
  { value: 'PRODUCTS', label: 'Products only' },
  { value: 'SOME_SERVICES', label: 'Chosen services' },
];

export const OFFER_STATE: Record<OfferState, { label: string; tone: string }> = {
  LIVE: { label: 'Live', tone: 'bg-success-soft text-success-foreground' },
  SCHEDULED: { label: 'Scheduled', tone: 'bg-primary-soft text-primary-dark' },
  ENDED: { label: 'Ended', tone: 'bg-muted text-muted-foreground' },
  PAUSED: { label: 'Paused', tone: 'bg-warning-soft text-warning-foreground' },
  USED_UP: { label: 'Used up', tone: 'bg-muted text-muted-foreground' },
};

/** What the client gets, in a few words: "20% off (up to ₹300)" or "₹100 off". */
export function offerHeadline(o: { kind: OfferKind; value: number; maxDiscount: number | null }) {
  const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
  if (o.kind === 'FLAT') return `${inr(o.value)} off`;
  return `${o.value}% off${o.maxDiscount ? ` (up to ${inr(o.maxDiscount)})` : ''}`;
}

/** A code as people type it: capitals and digits only. */
export const cleanCode = (v: string) =>
  v
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 20);

export interface OfferRule {
  kind: OfferKind;
  value: number;
  maxDiscount: number | null;
  minBill: number;
  appliesTo: OfferScope;
  serviceIds: string[];
}

export interface OfferLine {
  kind: 'SERVICE' | 'ITEM' | 'PACKAGE';
  serviceId?: string | null;
  productId?: string | null;
  /** What the line comes to after its own discount (and any package or member benefit). */
  net: number;
}

export function lineEligible(rule: OfferRule, l: OfferLine) {
  if (l.net <= 0 || l.kind === 'PACKAGE') return false;
  if (rule.appliesTo === 'ALL') return true;
  if (rule.appliesTo === 'SERVICES') return l.kind === 'SERVICE';
  if (rule.appliesTo === 'PRODUCTS') return l.kind === 'ITEM';
  return l.kind === 'SERVICE' && !!l.serviceId && rule.serviceIds.includes(l.serviceId);
}

/**
 * The offer's discount on each line, in whole rupees. Packages are never discounted and a
 * prepaid session is already ₹0. The amount is split over the eligible lines in proportion
 * to what they come to; rounding leftovers go to the largest lines. Returns the total and
 * the reason when the offer can't apply.
 */
export function splitOffer(
  rule: OfferRule,
  lines: OfferLine[]
): { total: number; perLine: number[]; reason: string | null } {
  const perLine = lines.map(() => 0);
  const eligible = lines
    .map((l, i) => ({ i, net: l.net }))
    .filter((x) => lineEligible(rule, lines[x.i]));
  const base = eligible.reduce((a, x) => a + x.net, 0);
  if (!base) return { total: 0, perLine, reason: 'Nothing on this bill qualifies for the offer.' };
  if (base < rule.minBill)
    return {
      total: 0,
      perLine,
      reason: `Needs a bill of at least ₹${rule.minBill.toLocaleString('en-IN')} on qualifying items.`,
    };
  let total = rule.kind === 'FLAT' ? rule.value : Math.round((base * rule.value) / 100);
  if (rule.maxDiscount !== null) total = Math.min(total, rule.maxDiscount);
  total = Math.min(total, base);
  const shares = eligible.map((x) => {
    const exact = (total * x.net) / base;
    return { i: x.i, floor: Math.floor(exact), rest: exact - Math.floor(exact), net: x.net };
  });
  let left = total - shares.reduce((a, s) => a + s.floor, 0);
  for (const s of [...shares].sort((a, b) => b.rest - a.rest || b.net - a.net)) {
    if (left <= 0) break;
    if (s.floor < s.net) {
      s.floor += 1;
      left -= 1;
    }
  }
  for (const s of shares) perLine[s.i] = s.floor;
  return { total, perLine, reason: null };
}

/** Today in India as YYYY-MM-DD. */
export function todayIst(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
}
