import 'server-only';
import { z } from 'zod';
import { sql } from './db';
import { audit } from './audit';
import { salaryForMonth, type PayType, type PayoutKind, type PayoutMode } from '@/lib/pay';

/**
 * Staff pay for one month.
 *   commission = sum of the commission written on each paid (not voided) bill
 *   salary     = the salary in force that month, for the days they were on the team
 *   balance    = salary + commission − everything paid against that month (payments + advances)
 */

export interface PayrollRow {
  staffId: string;
  name: string;
  role: 'RECEPTION' | 'STAFF';
  payType: PayType;
  commissionPct: number;
  /** The salary in force that month (before days are counted). */
  monthlySalary: number;
  removed: boolean;
  services: number;
  sales: number;
  commission: number;
  salary: number;
  salaryDays: number;
  totalDays: number;
  advances: number;
  payments: number;
  paid: number;
  balance: number;
}

export interface Payroll {
  month: string;
  rows: PayrollRow[];
  totals: { sales: number; commission: number; salary: number; paid: number; balance: number };
}

interface RawRow {
  staffId: string;
  name: string;
  role: 'RECEPTION' | 'STAFF';
  payType: PayType;
  commissionPct: number;
  joinedOn: string;
  leftOn: string | null;
  monthSalary: number;
  services: number;
  sales: number;
  commission: number;
  advances: number;
  payments: number;
}

async function rawPayroll(salonId: string, month: string, staffId?: string): Promise<RawRow[]> {
  const first = `${month}-01`;
  return sql<RawRow[]>`
    with bounds as (select ${first}::date as m0, (${first}::date + interval '1 month')::date as m1)
    select m.user_id as "staffId", coalesce(m.display_name, u.name, 'Staff') as name, m.role,
           m.pay_type as "payType", m.commission_pct::float8 as "commissionPct",
           to_char(m.created_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as "joinedOn",
           to_char(m.removed_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as "leftOn",
           coalesce((select h.monthly_salary from staff_salary_history h
                     where h.salon_id = m.salon_id and h.staff_id = m.user_id and h.effective_month <= b.m0
                     order by h.effective_month desc limit 1), 0) as "monthSalary",
           coalesce(bl.services, 0)::int as services, coalesce(bl.sales, 0)::int as sales,
           coalesce((select sum(e.amount) from staff_earnings e
                     where e.salon_id = m.salon_id and e.staff_id = m.user_id and e.voided_at is null
                       and e.business_date >= b.m0 and e.business_date < b.m1), 0)::int as commission,
           coalesce(p.advances, 0)::int as advances, coalesce(p.payments, 0)::int as payments
    from salon_members m
    join users u on u.id = m.user_id
    cross join bounds b
    left join lateral (
      select count(*) as services, sum(x.total) as sales from bills x
      join appointments a on a.id = x.appointment_id
      where x.salon_id = m.salon_id and a.staff_id = m.user_id and x.voided_at is null
        and x.business_date >= b.m0 and x.business_date < b.m1) bl on true
    left join lateral (
      select sum(amount) filter (where kind = 'ADVANCE') as advances,
             sum(amount) filter (where kind = 'PAYMENT') as payments
      from staff_payouts y
      where y.salon_id = m.salon_id and y.staff_id = m.user_id and y.month = b.m0 and y.voided_at is null) p on true
    where m.salon_id = ${salonId} and m.role <> 'OWNER'
      and (${staffId ?? null}::uuid is null or m.user_id = ${staffId ?? null}::uuid)
      and (m.created_at at time zone 'Asia/Kolkata')::date < b.m1
      and (m.removed_at is null or (m.removed_at at time zone 'Asia/Kolkata')::date >= b.m0
           or coalesce(p.payments, 0) + coalesce(p.advances, 0) > 0)
    order by (m.removed_at is null) desc, m.role desc, lower(coalesce(m.display_name, u.name))`;
}

function toRow(r: RawRow, month: string): PayrollRow {
  const s = salaryForMonth(r.monthSalary, month, r.joinedOn, r.leftOn);
  const paid = r.advances + r.payments;
  return {
    staffId: r.staffId,
    name: r.name,
    role: r.role,
    payType: r.payType,
    commissionPct: r.commissionPct,
    monthlySalary: r.monthSalary,
    removed: r.leftOn !== null,
    services: r.services,
    sales: r.sales,
    commission: r.commission,
    salary: s.amount,
    salaryDays: s.days,
    totalDays: s.totalDays,
    advances: r.advances,
    payments: r.payments,
    paid,
    balance: s.amount + r.commission - paid,
  };
}

export async function getPayroll(salonId: string, month: string): Promise<Payroll> {
  const rows = (await rawPayroll(salonId, month)).map((r) => toRow(r, month));
  const sum = (k: keyof PayrollRow) => rows.reduce((a, r) => a + (r[k] as number), 0);
  return {
    month,
    rows,
    totals: {
      sales: sum('sales'),
      commission: sum('commission'),
      salary: sum('salary'),
      paid: sum('paid'),
      balance: sum('balance'),
    },
  };
}

export interface PayDay {
  date: string;
  services: number;
  sales: number;
  commission: number;
}

export interface Payout {
  id: string;
  kind: PayoutKind;
  amount: number;
  mode: PayoutMode;
  note: string | null;
  paidOn: string;
  byName: string | null;
  voided: boolean;
}

export interface StaffPayDetail {
  row: PayrollRow;
  days: PayDay[];
  payouts: Payout[];
}

/** One person's month: the summary, each working day, and every payment made. */
export async function getStaffPay(
  salonId: string,
  staffId: string,
  month: string
): Promise<StaffPayDetail | null> {
  const [raw] = await rawPayroll(salonId, month, staffId);
  if (!raw) return null;
  const first = `${month}-01`;
  const [days, payouts] = await Promise.all([
    sql<PayDay[]>`
      select to_char(x.business_date, 'YYYY-MM-DD') as date, count(*)::int as services,
             sum(x.total)::int as sales, coalesce(sum(e.amount), 0)::int as commission
      from bills x
      join appointments a on a.id = x.appointment_id
      left join staff_earnings e on e.bill_id = x.id and e.voided_at is null
      where x.salon_id = ${salonId} and a.staff_id = ${staffId} and x.voided_at is null
        and x.business_date >= ${first}::date and x.business_date < (${first}::date + interval '1 month')
      group by x.business_date order by x.business_date desc`,
    sql<Payout[]>`
      select y.id, y.kind, y.amount, y.mode, y.note, to_char(y.paid_on, 'YYYY-MM-DD') as "paidOn",
             u.name as "byName", (y.voided_at is not null) as voided
      from staff_payouts y left join users u on u.id = y.created_by
      where y.salon_id = ${salonId} and y.staff_id = ${staffId} and y.month = ${first}::date
      order by y.paid_on desc, y.created_at desc`,
  ]);
  return { row: toRow(raw, month), days, payouts };
}

export const payoutInput = z.object({
  staffId: z.string().uuid(),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  kind: z.enum(['PAYMENT', 'ADVANCE']),
  amount: z
    .number({ message: 'Enter the amount' })
    .int('Whole rupees only')
    .min(1, 'Enter the amount')
    .max(1000000, 'That looks too high'),
  mode: z.enum(['CASH', 'UPI', 'BANK'], { message: 'Pick how you paid' }),
  note: z.string().trim().max(120).optional(),
});

export type PayoutResult =
  { ok: true } | { ok: false; error?: string; fieldErrors?: Record<string, string> };

/** Owner only (checked by the caller). */
export async function recordPayout(
  salonId: string,
  actorId: string,
  input: unknown
): Promise<PayoutResult> {
  const parsed = payoutInput.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[i.path.join('.') || '_'] ??= i.message;
    return { ok: false, fieldErrors };
  }
  const d = parsed.data;
  const [member] = await sql`
    select 1 from salon_members where salon_id = ${salonId} and user_id = ${d.staffId} and role <> 'OWNER'`;
  if (!member) return { ok: false, error: 'This staff member was not found.' };

  const [row] = await sql<{ id: string }[]>`
    insert into staff_payouts (salon_id, staff_id, month, kind, amount, mode, note, created_by)
    values (${salonId}, ${d.staffId}, ${`${d.month}-01`}::date, ${d.kind}, ${d.amount}::int, ${d.mode},
            ${d.note || null}, ${actorId})
    returning id`;
  await audit({
    actorId,
    action: 'pay.recorded',
    targetType: 'user',
    targetId: d.staffId,
    salonId,
    meta: { payoutId: row.id, month: d.month, kind: d.kind, amount: d.amount, mode: d.mode },
  });
  return { ok: true };
}

/** Owner only. A payment entered by mistake is crossed out, never deleted. */
export async function voidPayout(salonId: string, actorId: string, payoutId: string) {
  const [row] = await sql<{ staff_id: string; amount: number }[]>`
    update staff_payouts set voided_at = now(), voided_by = ${actorId}
    where id = ${payoutId} and salon_id = ${salonId} and voided_at is null
    returning staff_id, amount`;
  if (!row) return { ok: false as const, error: 'This payment was not found or is already void.' };
  await audit({
    actorId,
    action: 'pay.voided',
    targetType: 'user',
    targetId: row.staff_id,
    salonId,
    meta: { payoutId, amount: row.amount },
  });
  return { ok: true as const };
}
