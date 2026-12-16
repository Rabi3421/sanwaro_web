import 'server-only';
import { randomUUID } from 'node:crypto';
import { after } from 'next/server';
import type postgres from 'postgres';
import { sql } from './db';
import { adminAlertRecipients, appUrl, sendEmail } from './notify';
import { getSalonPlan, settlePending, startTrial } from './subscription';
import { mailPlanPaid } from './plan-mail';
import {
  capturePayment,
  checkoutSignatureOk,
  createOrder,
  fetchPayment,
  razorpayConfig,
  type RzpPayment,
} from './razorpay';
import {
  PLANS,
  PLAN_VERSION,
  nextTerm,
  upgradeQuote,
  type BillingCycle,
  type PlanKey,
  type SubscriptionRow,
} from '@/lib/plans';

/**
 * Paying for a plan. startCheckout makes a Razorpay order; the owner pays in Razorpay's window;
 * confirmCheckout (from the browser) or the webhook (from Razorpay) hands the payment to
 * applyPayment, which checks it, extends the plan once and gives a receipt number.
 */

type Fail = { ok: false; error: string };
const fail = (error: string): Fail => ({ ok: false, error });
const isPlan = (v: unknown): v is PlanKey => v === 'BASIC' || v === 'PRO';
const isCycle = (v: unknown): v is BillingCycle => v === 'MONTHLY' || v === 'YEARLY';
const rzpId = (v: unknown, prefix: string): v is string =>
  typeof v === 'string' && v.length <= 64 && new RegExp(`^${prefix}_[A-Za-z0-9]+$`).test(v);

export const paymentsEnabled = () => razorpayConfig() !== null;
export const paymentsLive = () => razorpayConfig()?.live === true;

export interface CheckoutStart {
  ok: true;
  keyId: string;
  orderId: string;
  /** paise */
  amount: number;
  description: string;
  prefill: { name?: string; email?: string; contact?: string };
  live: boolean;
}

/** Makes an order for the plan the owner chose. The price always comes from PLANS. */
export async function startCheckout(
  salonId: string,
  userId: string,
  plan: unknown,
  cycle: unknown,
  kind: 'TERM' | 'UPGRADE' = 'TERM'
): Promise<CheckoutStart | Fail> {
  const c = razorpayConfig();
  if (!c) return fail('Online payment isn’t switched on yet.');
  const s = await getSalonPlan(salonId);
  let q: { amount: number };
  if (kind === 'UPGRADE') {
    const u = upgradeQuote(s.row);
    if (!u.ok) return fail(u.reason);
    plan = 'PRO';
    cycle = u.cycle;
    q = u;
  } else {
    if (!isPlan(plan) || !isCycle(cycle)) return fail('Choose a plan.');
    const t = nextTerm(s.row, plan, cycle);
    if (!t.ok) return fail(t.reason);
    q = t;
  }
  if (!isPlan(plan) || !isCycle(cycle)) return fail('Choose a plan.');
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from subscription_payments
    where salon_id = ${salonId} and created_at > now() - interval '10 minutes'`;
  if (n >= 10) return fail('Too many tries. Wait a few minutes and try again.');

  const id = randomUUID();
  let orderId: string;
  try {
    const order = await createOrder(q.amount * 100, id, { salon_id: salonId, plan, cycle, kind });
    orderId = order.id;
  } catch (e) {
    console.error('razorpay order failed', e);
    return fail('Couldn’t reach Razorpay. Try again in a minute.');
  }
  await sql`
    insert into subscription_payments (id, salon_id, plan, billing_cycle, amount, live, order_id,
                                       plan_version, created_by, kind)
    values (${id}, ${salonId}, ${plan}, ${cycle}, ${q.amount}, ${c.live}, ${orderId},
            ${PLAN_VERSION}, ${userId}, ${kind})`;
  const [u] = await sql<{ name: string | null; email: string | null; phone: string | null }[]>`
    select name, email, phone from users where id = ${userId}`;
  return {
    ok: true,
    keyId: c.keyId,
    orderId,
    amount: q.amount * 100,
    description:
      kind === 'UPGRADE'
        ? 'Upgrade to Pro'
        : `${PLANS[plan].name} · ${cycle === 'YEARLY' ? '1 year' : '1 month'}`,
    prefill: {
      name: u?.name ?? undefined,
      email: u?.email ?? undefined,
      contact: u?.phone ?? undefined,
    },
    live: c.live,
  };
}

export interface PaidResult {
  ok: true;
  /** already applied earlier (by the webhook or a double click) */
  already: boolean;
  status: 'PAID' | 'NEEDS_REVIEW';
  paymentRowId: string;
  plan: PlanKey;
  periodEnd: string | null;
}

/** After Checkout's success callback: check the signature and the payment itself, then apply. */
export async function confirmCheckout(
  salonId: string,
  input: { orderId?: unknown; paymentId?: unknown; signature?: unknown }
): Promise<PaidResult | Fail> {
  const { orderId, paymentId, signature } = input;
  if (!rzpId(orderId, 'order') || !rzpId(paymentId, 'pay') || typeof signature !== 'string')
    return fail('Payment details are missing.');
  const [row] = await sql<{ id: string }[]>`
    select id from subscription_payments where order_id = ${orderId} and salon_id = ${salonId}`;
  if (!row) return fail('Payment not found.');
  if (!checkoutSignatureOk(orderId, paymentId, signature))
    return fail('We couldn’t verify this payment. If money was taken, it will be sorted out.');
  let p: RzpPayment;
  try {
    p = await fetchPayment(paymentId);
    if (p.order_id !== orderId) return fail('This payment belongs to another order.');
    p = await ensureCaptured(p);
  } catch (e) {
    console.error('razorpay payment check failed', e);
    return fail('Paid, but we couldn’t confirm it with Razorpay yet. This page updates shortly.');
  }
  if (p.status !== 'captured')
    return fail('The payment isn’t complete yet. This page updates once Razorpay confirms it.');
  return applyPayment(orderId, p);
}

/**
 * Captures an authorized payment. Razorpay usually captures by itself, so a capture that fails
 * because it already happened is fine: the payment is looked up again.
 */
async function ensureCaptured(p: RzpPayment): Promise<RzpPayment> {
  if (p.status !== 'authorized') return p;
  try {
    return await capturePayment(p.id, p.amount);
  } catch (e) {
    const again = await fetchPayment(p.id);
    if (again.status === 'captured') return again;
    throw e;
  }
}

/**
 * Work after a payment that shouldn't hold up the reply (Razorpay wants webhooks answered within
 * 5 seconds): runs after the response is sent, or straight away outside a request (scripts, tests).
 */
function later(fn: () => Promise<void>) {
  try {
    after(fn);
  } catch {
    return fn();
  }
}

const day = (d: Date | string) =>
  new Date(d).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

interface PayRow {
  id: string;
  salonId: string;
  plan: PlanKey;
  cycle: BillingCycle;
  amount: number;
  status: string;
  createdBy: string | null;
  periodEnd: Date | null;
  kind: 'TERM' | 'UPGRADE';
}

type Tx = postgres.Sql | postgres.TransactionSql;

/** The salon’s subscription row, locked for this transaction; a due move down is settled first. */
export async function lockSubscription(tx: Tx, salonId: string): Promise<SubscriptionRow> {
  const load = async () =>
    (
      await tx<SubscriptionRow[]>`
        select trial_started_at as "trialStartedAt", trial_ends_at as "trialEndsAt", plan,
               billing_cycle as "billingCycle", paid_until as "paidUntil",
               pending_plan as "pendingPlan", pending_from as "pendingFrom"
        from salon_subscriptions where salon_id = ${salonId} for update`
    )[0];
  let sub = await load();
  if (!sub) {
    await startTrial(tx, salonId, null);
    sub = await load();
  }
  if (sub.pendingFrom && new Date(sub.pendingFrom).getTime() <= Date.now()) {
    await settlePending(tx, salonId);
    sub = await load();
  }
  return sub;
}

/**
 * Writes a term worked out by nextTerm (paid or given free): a normal term, more Basic after a
 * waiting move down, or a move down that starts when Pro ends. Returns when Basic takes over, if
 * that is waiting.
 */
export async function writeTerm(
  tx: Tx,
  salonId: string,
  sub: SubscriptionRow,
  plan: PlanKey,
  cycle: BillingCycle,
  t: { start: string; end: string; kind: string }
): Promise<string | null> {
  if (sub.pendingPlan) {
    // Basic already waits for the end of Pro: this adds to the Basic time.
    await tx`update salon_subscriptions set paid_until = ${t.end}, billing_cycle = ${cycle},
             updated_at = now() where salon_id = ${salonId}`;
    return new Date(sub.pendingFrom!).toISOString();
  }
  if (t.kind === 'DOWNGRADE_SCHEDULED') {
    await tx`
      update salon_subscriptions
      set pending_plan = ${plan}, pending_from = ${t.start}, paid_until = ${t.end},
          billing_cycle = ${cycle}, updated_at = now()
      where salon_id = ${salonId}`;
    return t.start;
  }
  await tx`
    update salon_subscriptions
    set plan = ${plan}, billing_cycle = ${cycle}, paid_until = ${t.end},
        pending_plan = null, pending_from = null, updated_at = now()
    where salon_id = ${salonId}`;
  return null;
}

/**
 * Applies a captured payment once. Safe to call again for the same order (browser and webhook
 * both do): the row is locked and a paid row is returned as it is.
 */
export async function applyPayment(
  orderId: string,
  p: Pick<RzpPayment, 'id' | 'amount' | 'currency' | 'method'>,
  /** A super admin approving a payment held for review: the amount check is skipped. */
  opts: { approvedBy?: string } = {}
): Promise<PaidResult | Fail> {
  const approving = !!opts.approvedBy;
  let review: { salonId: string; reason: string } | null = null;
  let switchFrom: string | null = null;
  let paidMail: Parameters<typeof mailPlanPaid>[0] | null = null;
  const res = await sql.begin(async (tx): Promise<PaidResult | Fail> => {
    const [row] = await tx<PayRow[]>`
      select id, salon_id as "salonId", plan, billing_cycle as cycle, amount, status,
             created_by as "createdBy", period_end as "periodEnd", kind
      from subscription_payments where order_id = ${orderId} for update`;
    if (!row) return fail('Payment not found.');
    if (row.status === 'PAID' || (row.status === 'NEEDS_REVIEW' && !approving))
      return {
        ok: true,
        already: true,
        status: row.status,
        paymentRowId: row.id,
        plan: row.plan,
        periodEnd: row.periodEnd ? new Date(row.periodEnd).toISOString() : null,
      };
    if (approving && row.status !== 'NEEDS_REVIEW')
      return fail('This payment isn’t waiting for review.');
    const needsReview = async (reason: string): Promise<PaidResult | Fail> => {
      if (approving) return fail(`Still can’t apply it: ${reason}`);
      await tx`
        update subscription_payments
        set status = 'NEEDS_REVIEW', payment_id = ${p.id}, method = ${p.method ?? null},
            failure_reason = ${reason.slice(0, 300)}, paid_at = now()
        where id = ${row.id}`;
      review = { salonId: row.salonId, reason };
      return {
        ok: true,
        already: false,
        status: 'NEEDS_REVIEW',
        paymentRowId: row.id,
        plan: row.plan,
        periodEnd: null,
      };
    };
    if (!approving && (p.amount !== row.amount * 100 || (p.currency ?? 'INR') !== 'INR'))
      return needsReview(`Amount paid (${p.amount / 100} ${p.currency}) differs from the order.`);

    const sub = await lockSubscription(tx, row.salonId);
    const cycleWord = row.cycle === 'YEARLY' ? 'yearly' : 'monthly';
    const via = `Paid online${p.method ? ` (${p.method})` : ''}${approving ? ' · approved after review' : ''}`;
    let q: { start: string; end: string };
    if (row.kind === 'UPGRADE') {
      const u = upgradeQuote(sub);
      if (!u.ok) return needsReview(u.reason);
      q = { start: u.from, end: u.until };
      await tx`update salon_subscriptions set plan = 'PRO', updated_at = now()
               where salon_id = ${row.salonId}`;
      await tx`
        insert into subscription_events (salon_id, kind, plan, amount, note, actor_id)
        values (${row.salonId}, 'UPGRADED', 'PRO', ${row.amount},
                ${`${via} · Basic to Pro for ${u.days} days · until ${day(u.until)}`}, ${row.createdBy})`;
    } else {
      const t = nextTerm(sub, row.plan, row.cycle);
      if (!t.ok) return needsReview(t.reason);
      q = t;
      switchFrom = await writeTerm(tx, row.salonId, sub, row.plan, row.cycle, t);
      await tx`
        insert into subscription_events (salon_id, kind, plan, amount, note, actor_id)
        values (${row.salonId}, ${t.kind}, ${row.plan}, ${row.amount},
                ${`${via} · ${cycleWord} · ${switchFrom ? `from ${day(switchFrom)} ` : ''}until ${day(t.end)}`},
                ${row.createdBy})`;
    }
    // Receipt numbers run SW-2027-000001, 000002… per year, with no gaps: one at a time.
    await tx`select pg_advisory_xact_lock(hashtext('sanwaro_plan_receipt'))`;
    const [{ receiptNo }] = await tx<{ receiptNo: string }[]>`
      with y as (select 'SW-' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY') || '-' as prefix)
      select y.prefix || lpad((count(p.id) + 1)::text, 6, '0') as "receiptNo"
      from y left join subscription_payments p on p.receipt_no like y.prefix || '%'
      group by y.prefix`;
    const [done] = await tx<{ periodEnd: Date }[]>`
      update subscription_payments
      set status = 'PAID', payment_id = ${p.id}, method = ${p.method ?? null}, paid_at = now(),
          period_start = ${q.start}, period_end = ${q.end}, failure_reason = null,
          receipt_no = ${receiptNo}
      where id = ${row.id}
      returning period_end as "periodEnd"`;
    paidMail = {
      salonId: row.salonId,
      paymentRowId: row.id,
      kind: row.kind,
      plan: row.plan,
      amount: row.amount,
      receiptNo,
      start: q.start,
      end: q.end,
      switchFrom,
    };
    return {
      ok: true,
      already: false,
      status: 'PAID',
      paymentRowId: row.id,
      plan: row.plan,
      periodEnd: new Date(done.periodEnd).toISOString(),
    };
  });
  const held = review as { salonId: string; reason: string } | null;
  if (held) await later(() => alertReview(orderId, p.id, held));
  const mail = paidMail as Parameters<typeof mailPlanPaid>[0] | null;
  if (mail) {
    // Match the team to the new plan now (a Pro upgrade brings paused people back).
    await getSalonPlan(mail.salonId).catch((e) => console.error('plan refresh failed', e));
    await later(() => mailPlanPaid(mail).catch((e) => console.error('payment email failed', e)));
  }
  return res;
}

async function alertReview(
  orderId: string,
  paymentId: string,
  r: { salonId: string; reason: string }
) {
  try {
    const [salon] = await sql<{ name: string }[]>`select name from salons where id = ${r.salonId}`;
    const text = `A plan payment needs a look.\n\nSalon: ${salon?.name ?? r.salonId}\nRazorpay order: ${orderId}\nPayment: ${paymentId}\nWhy: ${r.reason}\n\nThe money was received but the plan was not changed. Fix the plan or refund the payment in Razorpay.\n${appUrl(`/admin/salons/${r.salonId}`)}`;
    for (const to of await adminAlertRecipients())
      await sendEmail({
        to,
        subject: 'Sanwaro: a plan payment needs review',
        text,
        kind: 'PAYMENT_REVIEW',
      });
  } catch (e) {
    console.error('payment review alert failed', e);
  }
}

interface WebhookEvent {
  event?: string;
  payload?: { payment?: { entity?: RzpPayment } };
}

/** Razorpay's webhook, after its signature is checked. Unknown orders are ignored. */
export async function handleRazorpayEvent(ev: WebhookEvent): Promise<string> {
  const p = ev.payload?.payment?.entity;
  if (!p?.order_id) return 'ignored';
  const [row] = await sql<{ amount: number; status: string }[]>`
    select amount, status from subscription_payments where order_id = ${p.order_id}`;
  if (!row) return 'not ours';
  if (ev.event === 'payment.failed') {
    await sql`
      update subscription_payments
      set status = 'FAILED', failure_reason = ${(p.error_description ?? 'Payment failed').slice(0, 300)}
      where order_id = ${p.order_id} and status = 'CREATED'`;
    return 'failed';
  }
  // Events can arrive in any order and more than once: look at what we already have first.
  if (ev.event === 'payment.authorized') {
    if (row.status === 'PAID' || row.status === 'NEEDS_REVIEW') return 'already';
    // A different amount is left uncaptured: Razorpay refunds it by itself after 3 days.
    if (p.amount !== row.amount * 100) return 'amount differs';
    const captured = await ensureCaptured(p);
    if (captured.status !== 'captured') return 'not captured';
    return (await applyPayment(p.order_id, captured)).ok ? 'captured' : 'error';
  }
  if (ev.event === 'payment.captured' || ev.event === 'order.paid') {
    const r = await applyPayment(p.order_id, p);
    return r.ok ? (r.already ? 'already' : 'applied') : 'error';
  }
  return 'ignored';
}

export interface PlanPayment {
  id: string;
  plan: PlanKey;
  cycle: BillingCycle;
  amount: number;
  status: 'PAID' | 'NEEDS_REVIEW';
  kind: 'TERM' | 'UPGRADE';
  live: boolean;
  receiptNo: string | null;
  method: string | null;
  paymentId: string | null;
  orderId: string;
  periodStart: Date | null;
  periodEnd: Date | null;
  paidAt: Date;
}

const payCols = sql`
  id, plan, billing_cycle as cycle, amount, status, kind, live, receipt_no as "receiptNo", method,
  payment_id as "paymentId", order_id as "orderId", period_start as "periodStart",
  period_end as "periodEnd", paid_at as "paidAt"`;

/** Money received for the salon's plan, newest first. */
export async function planPayments(salonId: string): Promise<PlanPayment[]> {
  return sql<PlanPayment[]>`
    select ${payCols} from subscription_payments
    where salon_id = ${salonId} and status in ('PAID', 'NEEDS_REVIEW')
    order by paid_at desc limit 100`;
}

export async function planReceipt(salonId: string, id: string) {
  const [r] = await sql<(PlanPayment & { salonName: string; address: string | null })[]>`
    select p.*, s.name as "salonName", concat_ws(', ', s.address, s.city) as address
    from (select ${payCols}, salon_id from subscription_payments
          where id = ${id} and salon_id = ${salonId} and status = 'PAID') p
    join salons s on s.id = p.salon_id`;
  return r ?? null;
}
