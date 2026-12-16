import 'server-only';
import type postgres from 'postgres';
import { sql } from './db';
import {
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
  billing_cycle as "billingCycle", paid_until as "paidUntil", pending_plan as "pendingPlan"`;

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

/** The salon’s plan right now. A salon without a record gets its trial on first look. */
export async function getSalonPlan(salonId: string, now = Date.now()): Promise<SalonPlan> {
  let [row] = await sql<
    SubscriptionRow[]
  >`select ${cols} from salon_subscriptions where salon_id = ${salonId}`;
  if (!row) {
    await startTrial(sql, salonId, null);
    [row] = await sql<
      SubscriptionRow[]
    >`select ${cols} from salon_subscriptions where salon_id = ${salonId}`;
  }
  return {
    ...subStatus(row, now),
    pendingPlan: row.pendingPlan,
    billingCycle: row.billingCycle,
    row,
  };
}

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
