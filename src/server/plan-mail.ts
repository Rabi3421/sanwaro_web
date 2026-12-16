import 'server-only';
import { sql } from './db';
import { appUrl, sendEmail } from './notify';
import { renderEmail } from './emails';
import { PLANS, type PlanKey } from '@/lib/plans';

/**
 * Emails to salon owners about their plan: reminders before the trial or term ends, grace and
 * expiry notices, and payment confirmations. Reminders carry the salon’s own numbers, so the
 * owner sees what Sanwaro is doing for them.
 */

const day = (d: Date | string) =>
  new Date(d).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const first = (n: string | null) => (n ?? '').trim().split(/\s+/)[0] || 'there';
const PLAN_URL = () => appUrl('/partner/dashboard/plan');

/** Owners of the salon who have an email address. */
export async function salonOwners(salonId: string) {
  return sql<{ userId: string; email: string; name: string | null; salonName: string }[]>`
    select u.id as "userId", u.email, u.name, s.name as "salonName"
    from salon_members m join users u on u.id = m.user_id join salons s on s.id = m.salon_id
    where m.salon_id = ${salonId} and m.role = 'OWNER' and m.removed_at is null
      and u.email is not null and u.status = 'ACTIVE'`;
}

/** The salon’s last 30 days on Sanwaro. */
export async function salonNumbers(salonId: string) {
  const [n] = await sql<{ bills: number; billed: number; bookings: number; clients: number }[]>`
    select
      (select count(*)::int from bills b where b.salon_id = ${salonId} and b.voided_at is null
         and b.created_at > now() - interval '30 days') as bills,
      (select coalesce(sum(b.total), 0)::int from bills b where b.salon_id = ${salonId}
         and b.voided_at is null and b.created_at > now() - interval '30 days') as billed,
      (select count(*)::int from appointments a where a.salon_id = ${salonId}
         and a.created_at > now() - interval '30 days') as bookings,
      (select count(distinct b.customer_id)::int from bills b where b.salon_id = ${salonId}
         and b.voided_at is null and b.created_at > now() - interval '30 days') as clients`;
  return n;
}

const numbersLine = (n: Awaited<ReturnType<typeof salonNumbers>>) =>
  n.bills + n.bookings > 0
    ? `In the last 30 days you handled ${n.bookings} bookings and walk-ins and billed ${inr(n.billed)} across ${n.bills} bills for ${n.clients} clients on Sanwaro.`
    : null;

export type NoticeKind = 'ENDS_7' | 'ENDS_3' | 'ENDS_1' | 'GRACE' | 'EXPIRED';

/** A reminder or notice about the trial or term ending. Returns how many emails went out. */
export async function mailPlanNotice(
  salonId: string,
  kind: NoticeKind,
  s: { trial: boolean; plan: PlanKey | null; endsAt: string; graceEndsAt: string; daysLeft: number }
): Promise<number> {
  const owners = await salonOwners(salonId);
  if (!owners.length) return 0;
  const numbers = numbersLine(await salonNumbers(salonId));
  const what = s.trial ? 'free trial' : `${PLANS[s.plan ?? 'BASIC'].name} plan`;
  const daysText = s.daysLeft <= 1 ? 'tomorrow' : `in ${s.daysLeft} days`;
  const content = {
    ENDS_7: {
      subject: `Your Sanwaro ${what} ends ${daysText}`,
      heading: `Your ${what} ends on ${day(s.endsAt)}`,
      lead: s.trial
        ? 'Choose Basic (₹100 a month) or Pro (₹200 a month) to keep everything running. If you pay now, your plan starts when the trial ends, so you keep every free day.'
        : 'Renew now and your next term starts when this one ends, so nothing stops.',
    },
    ENDS_3: {
      subject: `${s.daysLeft} days left on your Sanwaro ${what}`,
      heading: `${s.daysLeft} days left`,
      lead: `Your ${what} ends on ${day(s.endsAt)}. Choose a plan now so bookings, walk-ins and billing carry on without a break.`,
    },
    ENDS_1: {
      subject: `Your Sanwaro ${what} ends tomorrow`,
      heading: 'Last day tomorrow',
      lead: `Your ${what} ends on ${day(s.endsAt)}. It takes a minute to pay by UPI or card.`,
    },
    GRACE: {
      subject: `Your Sanwaro ${what} has ended: 3 days to choose a plan`,
      heading: 'Everything still works, for 3 more days',
      lead: `Your ${what} ended on ${day(s.endsAt)}. Until ${day(s.graceEndsAt)} everything keeps working. After that, new online bookings, walk-ins and sales pause until you choose a plan.`,
    },
    EXPIRED: {
      subject: 'New bookings are paused on Sanwaro',
      heading: 'New bookings and walk-ins are paused',
      lead: 'Your plan has ended, so customers can’t book you online and new walk-ins and sales are paused. Your bookings, bills, clients and reports are safe. Choose a plan and everything switches back on at once.',
    },
  }[kind];
  let sent = 0;
  for (const o of owners) {
    const { html, text } = renderEmail({
      preheader: content.lead.slice(0, 110),
      heading: content.heading,
      greeting: `Hi ${first(o.name)},`,
      paragraphs: [content.lead, ...(numbers ? [numbers] : [])],
      details: [
        ['Salon', o.salonName],
        ['Basic', '₹100 a month or ₹1,000 a year'],
        ['Pro', '₹200 a month or ₹2,000 a year'],
      ],
      button: { label: 'Choose a plan', url: PLAN_URL() },
      after: ['You can pay by UPI, card or net banking.'],
    });
    const r = await sendEmail({
      to: o.email,
      subject: content.subject,
      text,
      html,
      kind: `PLAN_${kind}`,
      userId: o.userId,
    });
    if (r.ok) sent++;
  }
  return sent;
}

/** Thanks for paying: what was bought, until when, and the receipt. */
export async function mailPlanPaid(p: {
  salonId: string;
  paymentRowId: string;
  kind: 'TERM' | 'UPGRADE';
  plan: PlanKey;
  amount: number;
  receiptNo: string;
  start: string;
  end: string;
  /** set when Basic starts after the Pro term already paid */
  switchFrom?: string | null;
}) {
  const owners = await salonOwners(p.salonId);
  const name = PLANS[p.plan].name;
  const lead =
    p.kind === 'UPGRADE'
      ? `You’re on Pro now, until ${day(p.end)}. Front desk accounts, packages, memberships, offers, loyalty and WhatsApp marketing are switched on.`
      : p.switchFrom
        ? `Pro carries on until ${day(p.switchFrom)}. Basic then runs until ${day(p.end)}.`
        : `${name} is paid until ${day(p.end)}.`;
  for (const o of owners) {
    const { html, text } = renderEmail({
      preheader: `Payment received: ${inr(p.amount)} for Sanwaro ${name}.`,
      heading: 'Payment received, thank you',
      greeting: `Hi ${first(o.name)},`,
      paragraphs: [lead],
      details: [
        ['Salon', o.salonName],
        ['Plan', p.kind === 'UPGRADE' ? 'Upgrade to Pro' : `Sanwaro ${name}`],
        ['Amount', inr(p.amount)],
        ['Covers', `${day(p.start)} – ${day(p.end)}`],
        ['Receipt', p.receiptNo],
      ],
      button: { label: 'View receipt', url: appUrl(`/partner/plan-receipt/${p.paymentRowId}`) },
    });
    await sendEmail({
      to: o.email,
      subject: `Payment received for Sanwaro ${name} (${p.receiptNo})`,
      text,
      html,
      kind: 'PLAN_PAID',
      userId: o.userId,
    });
  }
}
