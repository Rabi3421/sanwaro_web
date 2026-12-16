import 'server-only';
import { sql } from './db';
import { getSalonPlan } from './subscription';
import { mailPlanNotice, type NoticeKind } from './plan-mail';
import { subStatus, type SubscriptionRow } from '@/lib/plans';

/**
 * Run by the scheduler (with the WhatsApp dispatcher). Safe to run every few minutes:
 * - emails owners 7, 3 and 1 days before the trial or paid term ends, when it ends (grace) and
 *   when new bookings pause (expired); each notice once per term (subscription_notices);
 * - settles moves down to Basic and matches teams to the plan for salons nobody has opened.
 */

const DAY = 864e5;
/** Notices that a later one replaces, so a salon first seen at 2 days left gets one email. */
const EARLIER: Partial<Record<NoticeKind, NoticeKind[]>> = {
  ENDS_3: ['ENDS_7'],
  ENDS_1: ['ENDS_3', 'ENDS_7'],
};

export async function runPlanReminders(now = Date.now(), opts: { send?: boolean } = {}) {
  const send = opts.send !== false;
  const rows = await sql<(SubscriptionRow & { salonId: string; teamAccess: string | null })[]>`
    select ss.salon_id as "salonId", ss.trial_started_at as "trialStartedAt",
           ss.trial_ends_at as "trialEndsAt", ss.plan, ss.billing_cycle as "billingCycle",
           ss.paid_until as "paidUntil", ss.pending_plan as "pendingPlan",
           ss.pending_from as "pendingFrom", ss.team_access as "teamAccess"
    from salon_subscriptions ss join salons s on s.id = ss.salon_id
    where s.status = 'ACTIVE'`;
  const out = { checked: rows.length, synced: 0, notices: [] as string[], emails: 0 };
  for (const r of rows) {
    const st = subStatus(r, now);
    const due = r.pendingFrom && new Date(r.pendingFrom).getTime() <= now;
    if (due || r.teamAccess !== (st.access ?? 'NONE')) {
      await getSalonPlan(r.salonId, now);
      out.synced++;
    }
    // A trial with a plan already paid after it: nothing to remind.
    const paidAfterTrial =
      st.state === 'TRIAL' && r.paidUntil && new Date(r.paidUntil) > new Date(r.trialEndsAt);
    let kind: NoticeKind | null = null;
    if ((st.state === 'TRIAL' || st.state === 'ACTIVE') && !paidAfterTrial)
      kind =
        st.daysLeft <= 1
          ? 'ENDS_1'
          : st.daysLeft <= 3
            ? 'ENDS_3'
            : st.daysLeft <= 7
              ? 'ENDS_7'
              : null;
    else if (st.state === 'GRACE') kind = 'GRACE';
    else if (st.state === 'EXPIRED' && now - new Date(st.graceEndsAt).getTime() < 7 * DAY)
      kind = 'EXPIRED';
    if (!kind) continue;
    const fresh = await sql`
      insert into subscription_notices (salon_id, kind, period_end)
      values (${r.salonId}, ${kind}, ${st.endsAt})
      on conflict do nothing returning kind`;
    if (!fresh.length) continue;
    for (const k of EARLIER[kind] ?? [])
      await sql`insert into subscription_notices (salon_id, kind, period_end)
                values (${r.salonId}, ${k}, ${st.endsAt}) on conflict do nothing`;
    out.notices.push(`${r.salonId}:${kind}`);
    if (send)
      out.emails += await mailPlanNotice(r.salonId, kind, {
        trial: st.state === 'TRIAL' || (st.paidPlan === null && st.state !== 'ACTIVE'),
        plan: st.paidPlan,
        endsAt: st.endsAt,
        graceEndsAt: st.graceEndsAt,
        daysLeft: st.daysLeft,
      });
  }
  return out;
}
