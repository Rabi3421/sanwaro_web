import 'server-only';
import { z } from 'zod';
import type postgres from 'postgres';
import { sql } from './db';
import { audit } from './audit';
import { clientInfo } from './request';
import { appUrl, sendEmail } from './notify';
import { renderEmail } from './emails';
import { getSalonPlan } from './subscription';
import { applyPayment, lockSubscription, writeTerm } from './plan-payments';
import { salonOwners } from './plan-mail';
import type { SessionUser } from './auth/session';
import { PLANS, nextTerm, subStatus, type PlanKey, type SubscriptionRow } from '@/lib/plans';

/**
 * Super admin controls for salon plans: extend a trial, give free time, end a plan, record a
 * refund, and settle payments held for review. Every change needs a reason, goes into the plan
 * history and the audit log, and re-matches the salon’s team to its plan.
 */

type Result = { ok: true } | { ok: false; error: string };
const reasonInput = z
  .string()
  .trim()
  .min(5, 'Write a short reason (at least 5 characters).')
  .max(500, 'Keep the reason under 500 characters.');

const ID = /^[0-9a-f-]{36}$/i;
const DAY = 864e5;
const fail = (error: string) => ({ ok: false as const, error });
const isSuper = (a: SessionUser) => a.platformRole === 'SUPER_ADMIN';
const note = (r: string) => r.slice(0, 280);
const day = (d: Date | string) =>
  new Date(d).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

async function logIt(
  actor: SessionUser,
  action: string,
  salonId: string,
  meta: Record<string, unknown>
) {
  // No request (a script or test): log without the IP.
  const ip = await clientInfo().then(
    (c) => c.ip,
    () => null
  );
  await audit({
    actorId: actor.id,
    action,
    targetType: 'salon',
    targetId: salonId,
    salonId,
    meta,
    ip,
  });
}

/** Tells the owners about time Sanwaro gave them. */
async function mailGift(salonId: string, heading: string, line: string) {
  for (const o of await salonOwners(salonId)) {
    const { html, text } = renderEmail({
      preheader: line,
      heading,
      greeting: `Hi ${(o.name ?? '').split(' ')[0] || 'there'},`,
      paragraphs: [line, 'Nothing to do on your side: it’s already on your account.'],
      details: [['Salon', o.salonName]],
      button: { label: 'See your plan', url: appUrl('/partner/dashboard/plan') },
    });
    await sendEmail({
      to: o.email,
      subject: heading,
      text,
      html,
      kind: 'PLAN_GIFT',
      userId: o.userId,
    });
  }
}

const daysInput = (max: number) =>
  z.coerce
    .number()
    .int('Whole days only.')
    .min(1, 'At least 1 day.')
    .max(max, `At most ${max} days.`);

/** More free trial (Pro). Only while nothing is paid ahead; otherwise give free time. */
export async function extendTrial(
  actor: SessionUser,
  salonId: string,
  rawDays: unknown,
  rawReason: unknown
): Promise<Result> {
  if (!isSuper(actor)) return fail('Only a super admin can do this.');
  if (!ID.test(salonId)) return fail('Salon not found.');
  const days = daysInput(90).safeParse(rawDays);
  if (!days.success) return fail(days.error.issues[0].message);
  const reason = reasonInput.safeParse(rawReason);
  if (!reason.success) return fail(reason.error.issues[0].message);
  const res = await sql.begin(async (tx) => {
    const sub = await lockSubscription(tx, salonId);
    if (sub.paidUntil && new Date(sub.paidUntil).getTime() > Date.now())
      return fail('This salon has a plan paid ahead. Give free time instead.');
    const [r] = await tx<{ ends: Date }[]>`
      update salon_subscriptions
      set trial_ends_at = greatest(trial_ends_at, now()) + make_interval(days => ${days.data}::int),
          updated_at = now()
      where salon_id = ${salonId} returning trial_ends_at as ends`;
    await tx`insert into subscription_events (salon_id, kind, plan, note, actor_id)
             values (${salonId}, 'TRIAL_EXTENDED', 'PRO',
                     ${note(`+${days.data} days, until ${day(r.ends)} · ${reason.data}`)}, ${actor.id})`;
    return { ok: true as const, ends: r.ends };
  });
  if (!res.ok) return res;
  await getSalonPlan(salonId);
  await logIt(actor, 'plan.trial_extended', salonId, { days: days.data, reason: reason.data });
  await mailGift(
    salonId,
    'Your Sanwaro trial is longer',
    `Sanwaro added ${days.data} days to your free trial of Pro. It now runs until ${day(res.ends)}.`
  );
  return { ok: true };
}

/**
 * Free time on a plan, as if paid (amount ₹0): follows the same rules as paying (after the trial,
 * after what is paid, Basic after Pro). Giving Pro to a salon with Basic paid ahead first turns
 * those Basic days into Pro.
 */
export async function giveFreeTime(
  actor: SessionUser,
  salonId: string,
  rawPlan: unknown,
  rawDays: unknown,
  rawReason: unknown
): Promise<Result> {
  if (!isSuper(actor)) return fail('Only a super admin can do this.');
  if (!ID.test(salonId)) return fail('Salon not found.');
  if (rawPlan !== 'BASIC' && rawPlan !== 'PRO') return fail('Choose Basic or Pro.');
  const plan: PlanKey = rawPlan;
  const days = daysInput(366).safeParse(rawDays);
  if (!days.success) return fail(days.error.issues[0].message);
  const reason = reasonInput.safeParse(rawReason);
  if (!reason.success) return fail(reason.error.issues[0].message);

  const res = await sql.begin(async (tx) => {
    let sub = await lockSubscription(tx, salonId);
    const ahead = sub.paidUntil && new Date(sub.paidUntil).getTime() > Date.now();
    if (plan === 'PRO' && ahead && (sub.plan === 'BASIC' || sub.pendingPlan)) {
      // Basic days already paid (now or after Pro) become Pro.
      await tx`update salon_subscriptions set plan = 'PRO', pending_plan = null, pending_from = null,
               updated_at = now() where salon_id = ${salonId}`;
      await tx`insert into subscription_events (salon_id, kind, plan, amount, note, actor_id)
               values (${salonId}, 'UPGRADED', 'PRO', 0,
                       ${note(`Paid Basic days made Pro, free · ${reason.data}`)}, ${actor.id})`;
      sub = { ...sub, plan: 'PRO', pendingPlan: null, pendingFrom: null };
    }
    const t = nextTerm(sub, plan, 'MONTHLY');
    if (!t.ok) return fail(t.reason);
    const end = new Date(Date.parse(t.start) + days.data * DAY).toISOString();
    const term = { ...t, end };
    const switchFrom = await writeTerm(tx, salonId, sub, plan, sub.billingCycle ?? 'MONTHLY', term);
    await tx`insert into subscription_events (salon_id, kind, plan, amount, note, actor_id)
             values (${salonId}, 'FREE_TIME', ${plan}, 0,
                     ${note(`${days.data} free days of ${PLANS[plan].name}, ${switchFrom ? `from ${day(switchFrom)} ` : ''}until ${day(end)} · ${reason.data}`)},
                     ${actor.id})`;
    return { ok: true as const, end, switchFrom };
  });
  if (!res.ok) return res;
  await getSalonPlan(salonId);
  await logIt(actor, 'plan.free_time', salonId, { plan, days: days.data, reason: reason.data });
  await mailGift(
    salonId,
    `Sanwaro gave you ${days.data} free days of ${PLANS[plan].name}`,
    `${days.data} free days of ${PLANS[plan].name} are on your account. ${PLANS[plan].name} is now paid until ${day(res.end)}.`
  );
  return { ok: true };
}

/**
 * Ends the trial or paid term now, e.g. after a refund or abuse. With grace the salon gets the
 * usual 3 days; without it, new bookings pause at once. Nothing is deleted.
 */
export async function endPlanNow(
  actor: SessionUser,
  salonId: string,
  skipGrace: boolean,
  rawReason: unknown
): Promise<Result> {
  if (!isSuper(actor)) return fail('Only a super admin can do this.');
  if (!ID.test(salonId)) return fail('Salon not found.');
  const reason = reasonInput.safeParse(rawReason);
  if (!reason.success) return fail(reason.error.issues[0].message);
  const res = await sql.begin(async (tx) => {
    const sub = await lockSubscription(tx, salonId);
    const st = subStatus(sub);
    if (st.state === 'EXPIRED') return fail('This salon’s plan has already ended.');
    const at = skipGrace ? tx`now() - interval '3 days 1 minute'` : tx`now()`;
    await tx`
      update salon_subscriptions
      set trial_ends_at = greatest(trial_started_at + interval '1 second', least(trial_ends_at, ${at})),
          paid_until = case when plan is null then null
                            else greatest(trial_started_at + interval '1 second', least(paid_until, ${at})) end,
          pending_plan = null, pending_from = null, updated_at = now()
      where salon_id = ${salonId}`;
    await tx`insert into subscription_events (salon_id, kind, plan, note, actor_id)
             values (${salonId}, 'CANCELLED', ${st.access},
                     ${note(`${skipGrace ? 'Ended now, no grace' : 'Ended now, 3 days of grace'} · ${reason.data}`)},
                     ${actor.id})`;
    return { ok: true as const };
  });
  if (!res.ok) return res;
  await getSalonPlan(salonId);
  await logIt(actor, 'plan.ended', salonId, { skipGrace, reason: reason.data });
  return { ok: true };
}

/**
 * Records money given back (the refund itself is made in the Razorpay dashboard). A payment held
 * for review can be refunded whole, which closes it without changing the plan.
 */
export async function recordRefund(
  actor: SessionUser,
  paymentId: string,
  rawAmount: unknown,
  rawReason: unknown
): Promise<Result> {
  if (!isSuper(actor)) return fail('Only a super admin can do this.');
  if (!ID.test(paymentId)) return fail('Payment not found.');
  const reason = reasonInput.safeParse(rawReason);
  if (!reason.success) return fail(reason.error.issues[0].message);
  const amount = z.coerce
    .number()
    .int('Whole rupees only.')
    .min(1, 'At least ₹1.')
    .safeParse(rawAmount);
  if (!amount.success) return fail(amount.error.issues[0].message);
  const res = await sql.begin(async (tx) => {
    const [p] = await tx<
      {
        salonId: string;
        amount: number;
        refunded: number;
        status: string;
        receiptNo: string | null;
      }[]
    >`select salon_id as "salonId", amount, refunded_amount as refunded, status, receipt_no as "receiptNo"
      from subscription_payments where id = ${paymentId} for update`;
    if (!p) return fail('Payment not found.');
    if (p.status !== 'PAID' && p.status !== 'NEEDS_REVIEW')
      return fail('Only received payments can be refunded.');
    const left = p.amount - p.refunded;
    if (amount.data > left) return fail(`At most ₹${left} is left to refund on this payment.`);
    if (p.status === 'NEEDS_REVIEW' && amount.data !== p.amount)
      return fail(`A payment held for review is refunded whole (₹${p.amount}).`);
    await tx`
      update subscription_payments
      set refunded_amount = refunded_amount + ${amount.data}::int, refunded_at = now(),
          refund_note = ${note(reason.data)}, refunded_by = ${actor.id},
          status = case when status = 'NEEDS_REVIEW' then 'REFUNDED' else status end
      where id = ${paymentId}`;
    await tx`insert into subscription_events (salon_id, kind, amount, note, actor_id)
             values (${p.salonId}, 'REFUNDED', ${amount.data},
                     ${note(`${p.receiptNo ?? 'Payment held for review'} · ${reason.data}`)}, ${actor.id})`;
    return { ok: true as const, salonId: p.salonId };
  });
  if (!res.ok) return res;
  await logIt(actor, 'plan.refund_recorded', res.salonId, {
    paymentId,
    amount: amount.data,
    reason: reason.data,
  });
  return { ok: true };
}

/** Applies a payment that was held for review (e.g. a different amount arrived). */
export async function approveHeldPayment(
  actor: SessionUser,
  paymentId: string,
  rawReason: unknown
): Promise<Result> {
  if (!isSuper(actor)) return fail('Only a super admin can do this.');
  if (!ID.test(paymentId)) return fail('Payment not found.');
  const reason = reasonInput.safeParse(rawReason);
  if (!reason.success) return fail(reason.error.issues[0].message);
  const [p] = await sql<
    {
      salonId: string;
      orderId: string;
      paymentId: string;
      amount: number;
      method: string | null;
      status: string;
    }[]
  >`select salon_id as "salonId", order_id as "orderId", payment_id as "paymentId", amount, method, status
    from subscription_payments where id = ${paymentId}`;
  if (!p || p.status !== 'NEEDS_REVIEW') return fail('This payment isn’t waiting for review.');
  const r = await applyPayment(
    p.orderId,
    { id: p.paymentId, amount: p.amount * 100, currency: 'INR', method: p.method ?? undefined },
    { approvedBy: actor.id }
  );
  if (!r.ok) return r;
  await logIt(actor, 'plan.payment_approved', p.salonId, { paymentId, reason: reason.data });
  return { ok: true };
}

// ---------------------------------------------------------------- overview

export interface PlanOverview {
  counts: {
    trial: number;
    trialEnding: number;
    basic: number;
    pro: number;
    grace: number;
    expired: number;
  };
  /** Monthly value of running paid plans (yearly ÷ 12), whole rupees. */
  mrr: number;
  /** Of salons whose trial has ended, how many have ever paid. */
  conversion: { ended: number; paid: number };
  money: { live30: number; liveAll: number; refunded: number; test30: number };
  review: HeldPayment[];
  failed: HeldPayment[];
  recent: HeldPayment[];
  attention: AttentionSalon[];
}

export interface HeldPayment {
  id: string;
  salonId: string;
  salonName: string;
  plan: PlanKey;
  cycle: string;
  kind: string;
  amount: number;
  refunded: number;
  status: string;
  live: boolean;
  receiptNo: string | null;
  paymentId: string | null;
  reason: string | null;
  at: Date;
}

export interface AttentionSalon {
  salonId: string;
  name: string;
  city: string;
  state: string;
  label: string;
  endsAt: string;
  ownerPhone: string | null;
}

const payRows = (where: postgres.PendingQuery<postgres.Row[]>, limit: number) => sql<HeldPayment[]>`
  select p.id, p.salon_id as "salonId", s.name as "salonName", p.plan, p.billing_cycle as cycle,
         p.kind, p.amount, p.refunded_amount as refunded, p.status, p.live, p.receipt_no as "receiptNo",
         p.payment_id as "paymentId", coalesce(p.failure_reason, p.refund_note) as reason,
         coalesce(p.paid_at, p.created_at) as at
  from subscription_payments p join salons s on s.id = p.salon_id
  where ${where}
  order by coalesce(p.paid_at, p.created_at) desc limit ${limit}`;

export async function planOverview(now = Date.now()): Promise<PlanOverview> {
  const subs = await sql<
    (SubscriptionRow & {
      salonId: string;
      name: string;
      city: string;
      ownerPhone: string | null;
      everPaid: boolean;
    })[]
  >`
    select ss.salon_id as "salonId", s.name, s.city, ss.trial_started_at as "trialStartedAt",
           ss.trial_ends_at as "trialEndsAt", ss.plan, ss.billing_cycle as "billingCycle",
           ss.paid_until as "paidUntil", ss.pending_plan as "pendingPlan", ss.pending_from as "pendingFrom",
           (select u.phone from salon_members m join users u on u.id = m.user_id
             where m.salon_id = s.id and m.role = 'OWNER' and m.removed_at is null limit 1) as "ownerPhone",
           exists (select 1 from subscription_payments p where p.salon_id = s.id and p.status = 'PAID') as "everPaid"
    from salon_subscriptions ss join salons s on s.id = ss.salon_id
    where s.status = 'ACTIVE'`;
  const counts = { trial: 0, trialEnding: 0, basic: 0, pro: 0, grace: 0, expired: 0 };
  let mrr = 0;
  const conversion = { ended: 0, paid: 0 };
  const attention: AttentionSalon[] = [];
  for (const r of subs) {
    const st = subStatus(r, now);
    const paidAfterTrial = r.paidUntil && new Date(r.paidUntil) > new Date(r.trialEndsAt);
    if (new Date(r.trialEndsAt).getTime() <= now) {
      conversion.ended++;
      if (r.everPaid) conversion.paid++;
    }
    if (st.state === 'TRIAL') {
      counts.trial++;
      if (st.daysLeft <= 7 && !paidAfterTrial) {
        counts.trialEnding++;
        attention.push({
          ...pick(r),
          state: 'TRIAL',
          label: `Trial ends in ${st.daysLeft} days`,
          endsAt: st.endsAt,
        });
      }
    } else if (st.state === 'ACTIVE') {
      if (st.paidPlan === 'PRO') counts.pro++;
      else counts.basic++;
      const p = PLANS[st.paidPlan!];
      mrr += r.billingCycle === 'YEARLY' ? p.yearly / 12 : p.monthly;
      if (st.daysLeft <= 7)
        attention.push({
          ...pick(r),
          state: 'ACTIVE',
          label: `${p.name} ends in ${st.daysLeft} days`,
          endsAt: st.endsAt,
        });
    } else if (st.state === 'GRACE') {
      counts.grace++;
      attention.push({
        ...pick(r),
        state: 'GRACE',
        label: `In grace · ${st.graceDaysLeft} days to pay`,
        endsAt: st.endsAt,
      });
    } else {
      counts.expired++;
      if (now - new Date(st.graceEndsAt).getTime() < 30 * DAY)
        attention.push({
          ...pick(r),
          state: 'EXPIRED',
          label: 'Plan ended · bookings paused',
          endsAt: st.endsAt,
        });
    }
  }
  attention.sort((a, b) => a.endsAt.localeCompare(b.endsAt));
  const [m] = await sql<{ live30: number; liveAll: number; refunded: number; test30: number }[]>`
    select
      coalesce(sum(amount) filter (where live and status = 'PAID' and paid_at > now() - interval '30 days'), 0)::int as live30,
      coalesce(sum(amount) filter (where live and status = 'PAID'), 0)::int as "liveAll",
      coalesce(sum(refunded_amount) filter (where live), 0)::int as refunded,
      coalesce(sum(amount) filter (where not live and status = 'PAID' and paid_at > now() - interval '30 days'), 0)::int as test30
    from subscription_payments`;
  const [review, failed, recent] = await Promise.all([
    payRows(sql`p.status = 'NEEDS_REVIEW'`, 50),
    payRows(sql`p.status = 'FAILED' and p.created_at > now() - interval '14 days'`, 20),
    payRows(sql`p.status in ('PAID', 'REFUNDED')`, 30),
  ]);
  return { counts, mrr: Math.round(mrr), conversion, money: m, review, failed, recent, attention };
}

const pick = (r: { salonId: string; name: string; city: string; ownerPhone: string | null }) => ({
  salonId: r.salonId,
  name: r.name,
  city: r.city,
  ownerPhone: r.ownerPhone,
});

/** Every payment of one salon, for its admin page. */
export const salonPaymentsAdmin = (salonId: string) =>
  payRows(sql`p.salon_id = ${salonId} and p.status in ('PAID', 'NEEDS_REVIEW', 'REFUNDED')`, 100);
