import 'server-only';
import { z } from 'zod';
import { sql } from './db';
import { randomToken } from './crypto';
import { audit } from './audit';
import type { PaymentMode } from '@/lib/queue';

export const billInput = z.object({
  appointmentId: z.string().uuid(),
  lines: z
    .array(
      z.object({
        serviceId: z.string().uuid(),
        price: z.number({ message: 'Enter a price' }).int('Whole rupees only').min(0).max(100000),
      })
    )
    .min(1, 'Add at least one service')
    .max(20),
  discount: z.number().int('Whole rupees only').min(0, 'Discount can’t be negative').default(0),
  mode: z.enum(['CASH', 'UPI', 'CARD']),
});

export type BillResult =
  | { ok: true; billId: string; billNo: number; total: number; receiptCode: string }
  | { ok: false; error: string };

class BillError extends Error {}

/**
 * Takes payment for a visit. Works on a customer still in the chair (finishes them)
 * or one already marked done. Prices may be adjusted; the menu price is the default.
 */
export async function createBill(
  salonId: string,
  actorId: string,
  input: unknown
): Promise<BillResult> {
  const parsed = billInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;

  const subtotal = d.lines.reduce((a, l) => a + l.price, 0);
  if (d.discount > subtotal) return { ok: false, error: 'Discount can’t be more than the bill.' };
  const total = subtotal - d.discount;

  try {
    const result = await sql.begin(async (tx) => {
      const [appt] = await tx<
        { id: string; status: string; customer_id: string; staff_id: string | null }[]
      >`
        select id, status, customer_id, staff_id from appointments
        where id = ${d.appointmentId} and salon_id = ${salonId} for update`;
      if (!appt) throw new BillError('This visit was not found.');
      if (appt.status !== 'IN_SERVICE' && appt.status !== 'COMPLETED') {
        throw new BillError('Only a customer in the chair or just finished can be billed.');
      }
      const [paid] =
        await tx`select 1 from bills where appointment_id = ${appt.id} and voided_at is null`;
      if (paid) throw new BillError('This visit is already paid.');

      const ids = [...new Set(d.lines.map((l) => l.serviceId))];
      const [{ n }] = await tx<{ n: number }[]>`
        select count(*)::int as n from services where salon_id = ${salonId} and id = any(${ids}::uuid[])`;
      if (n !== ids.length) throw new BillError('Some services are not on this salon’s menu.');

      if (appt.status === 'IN_SERVICE') {
        await tx`update appointments set status = 'COMPLETED', finished_at = now(), ends_at = now(), updated_at = now()
                 where id = ${appt.id}`;
        await tx`update customers set last_visit_at = now(), updated_at = now() where id = ${appt.customer_id}`;
      }

      // The bill's lines become the visit's services, so history shows what was actually charged.
      await tx`delete from appointment_services where appointment_id = ${appt.id}`;
      for (const l of d.lines) {
        await tx`insert into appointment_services (appointment_id, service_id, price)
                 values (${appt.id}, ${l.serviceId}, ${l.price}::int)`;
      }
      await tx`update appointments set price_inr = ${subtotal}::int, updated_at = now() where id = ${appt.id}`;

      const receiptCode = randomToken(9);
      let bill: { id: string; bill_no: number } | undefined;
      for (let attempt = 0; attempt < 5 && !bill; attempt++) {
        try {
          [bill] = await tx.savepoint(
            (sp) => sp<{ id: string; bill_no: number }[]>`
            insert into bills (salon_id, customer_id, appointment_id, subtotal, discount, total, payment_mode,
                               bill_no, receipt_code, created_by)
            values (${salonId}, ${appt.customer_id}, ${appt.id}, ${subtotal}::int, ${d.discount}::int, ${total}::int,
                    ${d.mode}, (select coalesce(max(bill_no), 0) + 1 from bills where salon_id = ${salonId}),
                    ${receiptCode}, ${actorId})
            returning id, bill_no`
          );
        } catch (e) {
          if ((e as { constraint_name?: string }).constraint_name !== 'bills_salon_bill_no_unique')
            throw e;
        }
      }
      if (!bill) throw new Error('Could not number the bill');

      // Commission for the stylist who served, at their current rate, on the amount actually paid.
      if (appt.staff_id) {
        const [m] = await tx<{ pct: number }[]>`
          select commission_pct::float8 as pct from salon_members
          where salon_id = ${salonId} and user_id = ${appt.staff_id}`;
        if (m && m.pct > 0) {
          await tx`insert into staff_earnings (salon_id, staff_id, bill_id, amount, commission_pct)
                   values (${salonId}, ${appt.staff_id}, ${bill.id}, ${Math.round((total * m.pct) / 100)}::int, ${m.pct})`;
        }
      }
      return { billId: bill.id, billNo: bill.bill_no, receiptCode };
    });

    await audit({
      actorId,
      action: 'bill.created',
      targetType: 'bill',
      targetId: result.billId,
      salonId,
      meta: { billNo: result.billNo, total, discount: d.discount, mode: d.mode },
    });
    return { ok: true, ...result, total };
  } catch (e) {
    if (e instanceof BillError) return { ok: false, error: e.message };
    if ((e as { constraint_name?: string }).constraint_name === 'bills_one_per_appointment') {
      return { ok: false, error: 'This visit is already paid.' };
    }
    throw e;
  }
}

/** Owner only (checked by the caller). The visit goes back to "To bill"; the bill stays on record. */
export async function voidBill(salonId: string, actorId: string, billId: string, reason: string) {
  if (reason.trim().length < 3) return { ok: false as const, error: 'Write a short reason.' };
  const [bill] = await sql<{ bill_no: number; total: number }[]>`
    update bills set voided_at = now(), voided_by = ${actorId}, void_reason = ${reason.trim()}, updated_at = now()
    where id = ${billId} and salon_id = ${salonId} and voided_at is null
    returning bill_no, total`;
  if (!bill) return { ok: false as const, error: 'This bill was not found or is already void.' };
  await sql`update staff_earnings set voided_at = now(), updated_at = now() where bill_id = ${billId}`;
  await audit({
    actorId,
    action: 'bill.voided',
    targetType: 'bill',
    targetId: billId,
    salonId,
    meta: { billNo: bill.bill_no, total: bill.total, note: reason.trim() },
  });
  return { ok: true as const };
}

export interface Receipt {
  salonName: string;
  salonAddress: string;
  salonCity: string;
  billNo: number;
  paidAt: Date;
  customerName: string | null;
  stylistName: string | null;
  lines: { name: string; price: number }[];
  subtotal: number;
  discount: number;
  total: number;
  mode: PaymentMode;
  voided: boolean;
}

export async function getReceipt(code: string): Promise<Receipt | null> {
  if (!/^[\w-]{8,20}$/.test(code)) return null;
  const [r] = await sql<Receipt[]>`
    select s.name as "salonName", s.address as "salonAddress", s.city as "salonCity",
           b.bill_no as "billNo", b.paid_at as "paidAt",
           nullif(c.name, 'Walk-in') as "customerName",
           split_part(coalesce(m.display_name, u.name), ' ', 1) as "stylistName",
           coalesce((select json_agg(json_build_object('name', sv.name, 'price', x.price) order by sv.name)
                     from appointment_services x join services sv on sv.id = x.service_id
                     where x.appointment_id = b.appointment_id), '[]'::json) as lines,
           b.subtotal, b.discount, b.total, b.payment_mode as mode, (b.voided_at is not null) as voided
    from bills b
    join salons s on s.id = b.salon_id
    left join customers c on c.id = b.customer_id
    left join appointments a on a.id = b.appointment_id
    left join users u on u.id = a.staff_id
    left join salon_members m on m.salon_id = b.salon_id and m.user_id = a.staff_id
    where b.receipt_code = ${code}`;
  return r ?? null;
}
