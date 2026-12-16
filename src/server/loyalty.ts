import 'server-only';
import { z } from 'zod';
import type postgres from 'postgres';
import { sql } from './db';
import { audit } from './audit';
import { LOYALTY_DEFAULTS, type LoyaltyRules, type MoveKind } from '@/lib/loyalty';

/**
 * Loyalty points. Every change is a row in loyalty_moves; a balance is their sum. Points lapse
 * after the salon's expiry months without earning or using any: that is written as an EXPIRE
 * row the next time the client's points are touched, and reads treat them as gone already.
 */

type Db = postgres.Sql | postgres.TransactionSql;

export async function getLoyaltyRules(salonId: string, db: Db = sql): Promise<LoyaltyRules> {
  const [r] = await db<LoyaltyRules[]>`
    select enabled, earn_per_100 as "earnPer100", min_redeem as "minRedeem",
           max_redeem_pct as "maxRedeemPct", expiry_months as "expiryMonths",
           welcome_points as "welcomePoints"
    from loyalty_settings where salon_id = ${salonId}`;
  return r ?? LOYALTY_DEFAULTS;
}

const rulesInput = z.object({
  enabled: z.boolean(),
  earnPer100: z
    .number({ message: 'Enter the points' })
    .int('Whole points only')
    .min(1, 'At least 1')
    .max(50, 'At most 50 (50% back)'),
  minRedeem: z
    .number({ message: 'Enter the points' })
    .int('Whole points only')
    .min(1, 'At least 1')
    .max(100000),
  maxRedeemPct: z
    .number({ message: 'Enter a %' })
    .int('Whole numbers only')
    .min(1, 'At least 1%')
    .max(100, 'At most 100%'),
  expiryMonths: z
    .number()
    .int('Whole months only')
    .min(1, 'At least 1 month')
    .max(60, 'At most 60 months')
    .nullable(),
  welcomePoints: z.number().int('Whole points only').min(0).max(10000, 'At most 10,000').default(0),
});

export async function saveLoyaltyRules(salonId: string, actorId: string, input: unknown) {
  const parsed = rulesInput.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[i.path[0]?.toString() || '_'] ??= i.message;
    return { ok: false as const, fieldErrors };
  }
  const d = parsed.data;
  await sql`
    insert into loyalty_settings (salon_id, enabled, earn_per_100, min_redeem, max_redeem_pct, expiry_months,
                                  welcome_points, updated_by, updated_at)
    values (${salonId}, ${d.enabled}, ${d.earnPer100}, ${d.minRedeem}, ${d.maxRedeemPct}, ${d.expiryMonths},
            ${d.welcomePoints}, ${actorId}, now())
    on conflict (salon_id) do update set enabled = excluded.enabled, earn_per_100 = excluded.earn_per_100,
      min_redeem = excluded.min_redeem, max_redeem_pct = excluded.max_redeem_pct,
      expiry_months = excluded.expiry_months, welcome_points = excluded.welcome_points,
      updated_by = excluded.updated_by, updated_at = now()`;
  await audit({
    actorId,
    action: 'loyalty.settings',
    targetType: 'salon',
    targetId: salonId,
    salonId,
    meta: d,
  });
  return { ok: true as const };
}

// ---- balances ---------------------------------------------------------------------------

export interface PointsBalance {
  balance: number;
  /** When the points lapse if the client doesn't come back; null = they don't. */
  expiresAt: Date | null;
  /** Points that lapsed and haven't been written off yet (already left out of balance). */
  lapsed: number;
}

/** Activity that keeps points alive. */
const ACTIVE = sql`kind in ('EARN', 'REDEEM', 'BONUS', 'ADJUST')`;

export async function pointsBalance(
  db: Db,
  salonId: string,
  customerId: string,
  rules: LoyaltyRules
): Promise<PointsBalance> {
  const [r] = await db<{ sum: number; last: Date | null }[]>`
    select coalesce(sum(points), 0)::int as sum, max(created_at) filter (where ${ACTIVE}) as last
    from loyalty_moves where salon_id = ${salonId} and customer_id = ${customerId}`;
  if (!rules.expiryMonths || !r.last || r.sum <= 0)
    return { balance: r.sum, expiresAt: null, lapsed: 0 };
  const expiresAt = new Date(r.last);
  expiresAt.setMonth(expiresAt.getMonth() + rules.expiryMonths);
  if (expiresAt.getTime() > Date.now()) return { balance: r.sum, expiresAt, lapsed: 0 };
  return { balance: 0, expiresAt, lapsed: r.sum };
}

/** Writes lapsed points off, inside a transaction that has locked the customer row. */
async function writeOffLapsed(
  tx: postgres.TransactionSql,
  salonId: string,
  customerId: string,
  rules: LoyaltyRules
) {
  const b = await pointsBalance(tx, salonId, customerId, rules);
  if (b.lapsed > 0)
    await tx`insert into loyalty_moves (salon_id, customer_id, kind, points, note)
             values (${salonId}, ${customerId}, 'EXPIRE', ${-b.lapsed}::int,
                     ${`No visit for ${rules.expiryMonths} months`})`;
  return b.balance;
}

export class PointsError extends Error {}

/**
 * Inside createSale, before the bill is written: locks the client, writes off lapsed points
 * and returns the balance they can spend. Throws when the client can't collect points.
 */
export async function lockPoints(
  tx: postgres.TransactionSql,
  salonId: string,
  customerId: string | null,
  rules: LoyaltyRules
): Promise<number | null> {
  if (!rules.enabled || !customerId) return null;
  const [c] = await tx<{ phone: string | null }[]>`
    select phone from customers where id = ${customerId} for update`;
  if (!c?.phone) return null;
  return writeOffLapsed(tx, salonId, customerId, rules);
}

/** After the bill is written: the points it used and earned (and a first-bill welcome bonus). */
export async function recordSalePoints(
  tx: postgres.TransactionSql,
  o: {
    salonId: string;
    customerId: string;
    billId: string;
    actorId: string;
    used: number;
    earned: number;
    welcome: number;
  }
) {
  if (o.welcome > 0) {
    const [any] = await tx`select 1 from loyalty_moves where customer_id = ${o.customerId} limit 1`;
    if (!any)
      await tx`insert into loyalty_moves (salon_id, customer_id, kind, points, bill_id, note, created_by)
               values (${o.salonId}, ${o.customerId}, 'BONUS', ${o.welcome}::int, ${o.billId}, 'Welcome bonus', ${o.actorId})`;
  }
  if (o.used > 0)
    await tx`insert into loyalty_moves (salon_id, customer_id, kind, points, bill_id, created_by)
             values (${o.salonId}, ${o.customerId}, 'REDEEM', ${-o.used}::int, ${o.billId}, ${o.actorId})`;
  if (o.earned > 0)
    await tx`insert into loyalty_moves (salon_id, customer_id, kind, points, bill_id, created_by)
             values (${o.salonId}, ${o.customerId}, 'EARN', ${o.earned}::int, ${o.billId}, ${o.actorId})`;
}

/** Voiding a bill takes back what it earned and returns what it used, in one row. */
export async function reverseBillPoints(
  tx: postgres.TransactionSql,
  billId: string,
  actorId: string
) {
  const rows = await tx<{ salon_id: string; customer_id: string; n: number }[]>`
    select salon_id, customer_id, sum(points)::int as n from loyalty_moves
    where bill_id = ${billId} and kind in ('EARN', 'REDEEM', 'BONUS')
    group by salon_id, customer_id`;
  for (const r of rows)
    if (r.n !== 0)
      await tx`insert into loyalty_moves (salon_id, customer_id, kind, points, bill_id, note, created_by)
               values (${r.salon_id}, ${r.customer_id}, 'REVERSE', ${-r.n}::int, ${billId}, 'Bill voided', ${actorId})`;
}

/** The owner adds or takes away points by hand, with a reason. */
export async function adjustPoints(
  salonId: string,
  actorId: string,
  customerId: string,
  points: number,
  note: string
) {
  if (!Number.isInteger(points) || points === 0 || Math.abs(points) > 100000)
    return { ok: false as const, error: 'Enter the points to add or take away.' };
  const why = note.trim().slice(0, 200);
  if (why.length < 3) return { ok: false as const, error: 'Write a short reason.' };
  const rules = await getLoyaltyRules(salonId);
  const res = await sql.begin(async (tx) => {
    const [c] = await tx<{ phone: string | null }[]>`
      select phone from customers where id = ${customerId} and salon_id = ${salonId} for update`;
    if (!c) return { ok: false as const, error: 'This client was not found.' };
    if (!c.phone) return { ok: false as const, error: 'Points need the client’s mobile number.' };
    const balance = await writeOffLapsed(tx, salonId, customerId, rules);
    if (balance + points < 0)
      return { ok: false as const, error: `The client has only ${balance} points to take away.` };
    await tx`insert into loyalty_moves (salon_id, customer_id, kind, points, note, created_by)
             values (${salonId}, ${customerId}, 'ADJUST', ${points}::int, ${why}, ${actorId})`;
    return { ok: true as const, balance: balance + points };
  });
  if (res.ok)
    await audit({
      actorId,
      action: 'loyalty.adjusted',
      targetType: 'customer',
      targetId: customerId,
      salonId,
      meta: { points, note: why },
    });
  return res;
}

// ---- reading ----------------------------------------------------------------------------

export interface PointsMove {
  id: string;
  kind: MoveKind;
  points: number;
  note: string | null;
  billNo: number | null;
  at: Date;
  customerId: string;
  customerName: string;
}

const MOVE_COLS = sql`
  m.id, m.kind, m.points, m.note, b.bill_no as "billNo", m.created_at as at,
  m.customer_id as "customerId", coalesce(c.name, 'Client') as "customerName"`;

export async function customerPoints(salonId: string, customerId: string) {
  const rules = await getLoyaltyRules(salonId);
  const [balance, moves] = await Promise.all([
    pointsBalance(sql, salonId, customerId, rules),
    sql<PointsMove[]>`
      select ${MOVE_COLS}
      from loyalty_moves m join customers c on c.id = m.customer_id left join bills b on b.id = m.bill_id
      where m.salon_id = ${salonId} and m.customer_id = ${customerId}
      order by m.created_at desc limit 20`,
  ]);
  return { enabled: rules.enabled, ...balance, moves };
}

export interface PointsHolder {
  customerId: string;
  name: string;
  phone: string | null;
  balance: number;
  earned: number;
  used: number;
  lastAt: Date | null;
}

export async function loyaltyOverview(salonId: string) {
  const rules = await getLoyaltyRules(salonId);
  // A client's points count as lapsed once their last activity is older than the expiry.
  const live = rules.expiryMonths
    ? sql`(t.last_at is null or t.last_at > now() - make_interval(months => ${rules.expiryMonths}::int))`
    : sql`true`;
  const [holders, [totals], recent] = await Promise.all([
    sql<PointsHolder[]>`
      select * from (
        select t.customer_id as "customerId", c.name, c.phone,
               case when ${live} then t.balance else 0 end as balance,
               t.earned, t.used, t.last_at as "lastAt"
        from (
          select customer_id, sum(points)::int as balance,
                 coalesce(sum(points) filter (where kind in ('EARN', 'BONUS')), 0)::int as earned,
                 coalesce(-sum(points) filter (where kind = 'REDEEM'), 0)::int as used,
                 max(created_at) filter (where ${ACTIVE}) as last_at
          from loyalty_moves where salon_id = ${salonId} group by customer_id
        ) t join customers c on c.id = t.customer_id
      ) x
      where balance > 0
      order by balance desc limit 100`,
    sql<{ earned30: number; used30: number; clients: number; outstanding: number }[]>`
      with t as (
        select customer_id, sum(points)::int as balance, max(created_at) filter (where ${ACTIVE}) as last_at
        from loyalty_moves where salon_id = ${salonId} group by customer_id
      )
      select (select count(*)::int from t where balance > 0 and ${live}) as clients,
             (select coalesce(sum(balance), 0)::int from t where balance > 0 and ${live}) as outstanding,
             (select coalesce(sum(points), 0)::int from loyalty_moves
               where salon_id = ${salonId} and kind in ('EARN', 'BONUS')
                 and created_at > now() - interval '30 days') as earned30,
             (select coalesce(-sum(points), 0)::int from loyalty_moves
               where salon_id = ${salonId} and kind = 'REDEEM'
                 and created_at > now() - interval '30 days') as used30`,
    sql<PointsMove[]>`
      select ${MOVE_COLS}
      from loyalty_moves m join customers c on c.id = m.customer_id left join bills b on b.id = m.bill_id
      where m.salon_id = ${salonId}
      order by m.created_at desc limit 40`,
  ]);
  return {
    rules,
    holders,
    totals,
    recent,
  };
}

/**
 * The rules billing uses. Loyalty is part of Pro: on Basic clients earn nothing new (and no
 * welcome points) but can still spend points they already have.
 */
export function rulesForPlan(r: LoyaltyRules, pro: boolean): LoyaltyRules {
  return pro ? r : { ...r, earnPer100: 0, welcomePoints: 0 };
}
