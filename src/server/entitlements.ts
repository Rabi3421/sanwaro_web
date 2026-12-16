import 'server-only';
import { cache } from 'react';
import { getSalonPlan } from './subscription';
import {
  PLANS,
  PRO_FEATURES,
  type PlanKey,
  type PlanRules,
  type ProFeature,
  type SubState,
} from '@/lib/plans';

/**
 * What a salon’s plan lets it do, decided on the server. Every page, action and billing path
 * asks here; the screens only show what this says. Trial and Pro get Pro; Basic, and a salon
 * whose plan has lapsed, get Basic’s limits (Phase 4 adds what stops after grace).
 */

export interface Entitlements {
  state: SubState;
  access: PlanKey | null;
  pro: boolean;
  rules: PlanRules;
  historyDays: number | null;
  /** New bookings, walk-ins and sales: off once the plan has run out (after grace). */
  canTakeNew: boolean;
}

export const getEntitlements = cache(async (salonId: string): Promise<Entitlements> => {
  const p = await getSalonPlan(salonId);
  const pro = p.access === 'PRO';
  const rules = PLANS[pro ? 'PRO' : 'BASIC'];
  return {
    state: p.state,
    access: p.access,
    pro,
    rules,
    historyDays: rules.historyDays,
    canTakeNew: p.access !== null,
  };
});

export const proMessage = (f: ProFeature) =>
  `${PRO_FEATURES[f].label} ${f === 'whatsapp' ? 'is' : 'are'} part of Pro. See Plan & billing to upgrade.`;

/** null when the salon may use the feature, else an error result for an action to return. */
export async function proOnly(
  salonId: string,
  f: ProFeature
): Promise<{ ok: false; error: string; fieldErrors?: Record<string, string> } | null> {
  const e = await getEntitlements(salonId);
  return e.pro ? null : { ok: false, error: proMessage(f) };
}

const shift = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Earliest date the plan’s reports may show (India date), or null for the whole history. */
export function historyFloor(e: Entitlements, today: string): string | null {
  return e.historyDays ? shift(today, -(e.historyDays - 1)) : null;
}

/** A requested start date, moved up to the plan’s limit. */
export function clampFrom(from: string | null, floor: string | null): string | null {
  if (!floor) return from;
  return !from || from < floor ? floor : from;
}

export const PLAN_ENDED =
  'Your Sanwaro plan has ended, so new bookings, walk-ins and sales are paused. Existing bookings still work. Choose a plan in Plan & billing to switch everything back on.';

/** null while the salon can take new work, else an error result for an action to return. */
export async function newWorkBlocked(
  salonId: string
): Promise<{ ok: false; error: string } | null> {
  return (await getEntitlements(salonId)).canTakeNew ? null : { ok: false, error: PLAN_ENDED };
}
