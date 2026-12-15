/** Loyalty points: rules shared by the server, the POS preview and the pages. 1 point = ₹1. */

export type MoveKind = 'EARN' | 'REDEEM' | 'BONUS' | 'ADJUST' | 'EXPIRE' | 'REVERSE';

export interface LoyaltyRules {
  enabled: boolean;
  earnPer100: number;
  minRedeem: number;
  maxRedeemPct: number;
  expiryMonths: number | null;
  welcomePoints: number;
}

export const LOYALTY_DEFAULTS: LoyaltyRules = {
  enabled: false,
  earnPer100: 5,
  minRedeem: 100,
  maxRedeemPct: 50,
  expiryMonths: 12,
  welcomePoints: 0,
};

export const MOVE_LABEL: Record<MoveKind, string> = {
  EARN: 'Earned',
  REDEEM: 'Used',
  BONUS: 'Welcome bonus',
  ADJUST: 'Adjusted',
  EXPIRE: 'Expired',
  REVERSE: 'Bill voided',
};

/** Points a bill earns: whole points on what it comes to after discounts, tip not counted. */
export const pointsEarned = (billTotal: number, earnPer100: number) =>
  billTotal > 0 ? Math.floor((billTotal * earnPer100) / 100) : 0;

/** The most points this bill can take, and why not more. */
export function redeemLimit(rules: LoyaltyRules, balance: number, billNet: number) {
  const byBill = Math.floor((billNet * rules.maxRedeemPct) / 100);
  const max = Math.max(0, Math.min(balance, byBill, billNet));
  return { max, enough: balance >= rules.minRedeem };
}

/** Why a number of points can't be used on this bill, or null when it can. */
export function redeemProblem(rules: LoyaltyRules, balance: number, billNet: number, use: number) {
  if (!rules.enabled) return 'Loyalty points are turned off.';
  if (use > balance) return `The client has only ${balance.toLocaleString('en-IN')} points.`;
  if (use < rules.minRedeem)
    return `At least ${rules.minRedeem.toLocaleString('en-IN')} points can be used at a time.`;
  const { max } = redeemLimit(rules, balance, billNet);
  if (use > max)
    return `Points can pay up to ${rules.maxRedeemPct}% of this bill: ${max.toLocaleString('en-IN')} points.`;
  return null;
}
