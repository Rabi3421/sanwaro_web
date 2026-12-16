import 'server-only';
import type postgres from 'postgres';
import { sql } from './db';
import {
  GRACE_DAYS,
  PLANS,
  PLAN_VERSION,
  TRIAL_DAYS,
  subStatus,
  type PlanKey,
  type SubStatus,
  type SubscriptionRow,
} from '@/lib/plans';

/**
 * Salon subscriptions. The trial starts when a salon is approved; every state (trial, active,
 * grace, expired) is worked out here from stored dates and the server’s clock.
 */

type Db = postgres.Sql | postgres.TransactionSql;

const cols = sql`
  trial_started_at as "trialStartedAt", trial_ends_at as "trialEndsAt", plan,
  billing_cycle as "billingCycle", paid_until as "paidUntil", pending_plan as "pendingPlan",
  pending_from as "pendingFrom", team_access as "teamAccess"`;

type Row = SubscriptionRow & { teamAccess: string | null };

/** Gives a salon its free trial, once. Called when the salon is approved. */
export async function startTrial(db: Db, salonId: string, actorId: string | null) {
  const rows = await db`
    insert into salon_subscriptions (salon_id, trial_started_at, trial_ends_at, plan_version)
    values (${salonId}, now(), now() + make_interval(days => ${TRIAL_DAYS}::int), ${PLAN_VERSION})
    on conflict (salon_id) do nothing
    returning salon_id`;
  if (rows.length)
    await db`insert into subscription_events (salon_id, kind, plan, actor_id, note)
             values (${salonId}, 'TRIAL_STARTED', 'PRO', ${actorId}, ${`${TRIAL_DAYS}-day free trial of Pro`})`;
  return rows.length > 0;
}

export interface SalonPlan extends SubStatus {
  pendingPlan: PlanKey | null;
  billingCycle: 'MONTHLY' | 'YEARLY' | null;
  /** The stored row, for working out what a payment would buy (nextTerm). */
  row: SubscriptionRow;
}

/**
 * The salon’s plan right now. A salon without a record gets its trial on first look. Also does
 * what is due: a move down to Basic whose date has come becomes the plan, and the team is matched
 * to the plan whenever the plan changes (syncTeam).
 */
export async function getSalonPlan(salonId: string, now = Date.now()): Promise<SalonPlan> {
  const load = async () =>
    (await sql<Row[]>`select ${cols} from salon_subscriptions where salon_id = ${salonId}`)[0];
  let row = await load();
  if (!row) {
    await startTrial(sql, salonId, null);
    row = await load();
  }
  if (row.pendingPlan && row.pendingFrom && now >= new Date(row.pendingFrom).getTime()) {
    await settlePending(sql, salonId);
    row = await load();
  }
  const st = subStatus(row, now);
  if (row.teamAccess !== (st.access ?? 'NONE')) await syncTeam(sql, salonId, st.access);
  return { ...st, pendingPlan: row.pendingPlan, billingCycle: row.billingCycle, row };
}

/** A move down to Basic whose date has come becomes the plan. */
export async function settlePending(db: Db, salonId: string) {
  const [done] = await db<{ plan: PlanKey }[]>`
    update salon_subscriptions
    set plan = pending_plan, pending_plan = null, pending_from = null, updated_at = now()
    where salon_id = ${salonId} and pending_from <= now()
    returning plan`;
  if (done)
    await db`insert into subscription_events (salon_id, kind, plan, note)
             values (${salonId}, 'DOWNGRADED', ${done.plan}, 'The paid Pro term ended; Basic started')`;
}

/**
 * Matches the team to the plan. On Pro everyone paused by the plan comes back. On Basic (and when
 * the plan has run out) only service staff can work, up to Basic’s limit: the owner’s picks
 * first, then the longest-serving; everyone else is paused (inactive, not removed: their
 * history stays and they come back on Pro).
 */
export async function syncTeam(db: Db, salonId: string, access: PlanKey | null) {
  if (access === 'PRO') {
    await db`
      update salon_members set active = true, plan_paused = false, updated_at = now()
      where salon_id = ${salonId} and plan_paused and removed_at is null`;
  } else {
    const max = PLANS.BASIC.maxStaff;
    await db`
      with team as (
        select user_id,
               role = 'STAFF' and row_number() over (
                 partition by role = 'STAFF' order by plan_keep desc, created_at, user_id
               ) <= ${max}::int as keep
        from salon_members
        where salon_id = ${salonId} and role <> 'OWNER' and removed_at is null
          and (active or plan_paused)
      )
      update salon_members m
      set active = t.keep, plan_paused = not t.keep, updated_at = now()
      from team t
      where m.salon_id = ${salonId} and m.user_id = t.user_id and m.active <> t.keep`;
  }
  await db`update salon_subscriptions set team_access = ${access ?? 'NONE'} where salon_id = ${salonId}`;
}

/**
 * SQL test: the salon can take new bookings and walk-ins, i.e. its plan hasn’t run out (trial
 * or paid term, plus grace). `salonId` is a fragment, e.g. sql`s.id` or sql`${id}`.
 */
export const takingNew = (salonId: postgres.PendingQuery<postgres.Row[]>) => sql`
  not exists (select 1 from salon_subscriptions ss
              where ss.salon_id = ${salonId}
                and greatest(ss.trial_ends_at, coalesce(ss.paid_until, ss.trial_ends_at))
                    + make_interval(days => ${GRACE_DAYS}::int) <= now())`;

export interface SubEvent {
  id: string;
  kind: string;
  plan: PlanKey | null;
  amount: number | null;
  note: string | null;
  by: string | null;
  createdAt: Date;
}

export async function subscriptionHistory(salonId: string): Promise<SubEvent[]> {
  return sql<SubEvent[]>`
    select e.id, e.kind, e.plan, e.amount, e.note, coalesce(u.name, u.email) as by, e.created_at as "createdAt"
    from subscription_events e left join users u on u.id = e.actor_id
    where e.salon_id = ${salonId} order by e.created_at desc limit 50`;
}

/** Plan status for many salons at once (super admin lists). */
export async function salonPlans(salonIds: string[], now = Date.now()) {
  if (!salonIds.length) return new Map<string, SubStatus>();
  const rows = await sql<(SubscriptionRow & { salonId: string })[]>`
    select salon_id as "salonId", ${cols} from salon_subscriptions where salon_id = any(${salonIds}::uuid[])`;
  return new Map(rows.map((r) => [r.salonId, subStatus(r, now)]));
}
