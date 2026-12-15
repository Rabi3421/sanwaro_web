import 'server-only';
import { z } from 'zod';
import { sql } from './db';
import { reverseBillPoints } from './loyalty';
import { createSale } from './pos';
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

/**
 * Takes payment for a visit from the queue's bill dialog (one payment mode, one discount for
 * the whole bill). It goes through the same createSale as the POS, so both make identical bills.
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

  // Spread the bill discount over the lines by price; rounding goes on the dearest line.
  const shares = d.lines.map((l) => (subtotal ? Math.floor((l.price * d.discount) / subtotal) : 0));
  const dearest = d.lines.reduce((best, l, i) => (l.price > d.lines[best].price ? i : best), 0);
  shares[dearest] += d.discount - shares.reduce((a, n) => a + n, 0);

  const res = await createSale(salonId, actorId, {
    mode: 'SETTLE',
    appointmentId: d.appointmentId,
    customer: { type: 'GUEST' },
    lines: d.lines.map((l, i) => ({
      kind: 'SERVICE',
      serviceId: l.serviceId,
      qty: 1,
      unitPrice: l.price,
      discount: shares[i],
    })),
    payments: total > 0 ? [{ mode: d.mode, amount: total }] : [],
  });
  if (!res.ok) return res;
  return {
    ok: true,
    billId: res.billId,
    billNo: res.billNo,
    total: res.total,
    receiptCode: res.receiptCode,
  };
}

/**
 * Owner only (checked by the caller). The visit goes back to "To bill"; the bill stays on record;
 * products sold on it go back on the shelf.
 */
export async function voidBill(salonId: string, actorId: string, billId: string, reason: string) {
  if (reason.trim().length < 3) return { ok: false as const, error: 'Write a short reason.' };
  const bill = await sql.begin(async (tx) => {
    // A package sold on this bill can't be taken back once its sessions were used elsewhere.
    const [usedLater] = await tx<{ bill_no: number; name: string }[]>`
      select b.bill_no, h.name from holdings h
      join redemptions r on r.holding_id = h.id and r.voided_at is null and r.bill_id <> ${billId}
      join bills b on b.id = r.bill_id
      where h.bill_id = ${billId} and h.salon_id = ${salonId}
      order by b.bill_no limit 1`;
    if (usedLater)
      return {
        blocked: `${usedLater.name} from this bill was used on bill #${usedLater.bill_no}. Void that bill first.`,
      } as const;
    const [b] = await tx<{ bill_no: number; total: number }[]>`
      update bills set voided_at = now(), voided_by = ${actorId}, void_reason = ${reason.trim()}, updated_at = now()
      where id = ${billId} and salon_id = ${salonId} and voided_at is null
      returning bill_no, total`;
    if (!b) return null;
    await tx`update staff_earnings set voided_at = now(), updated_at = now() where bill_id = ${billId}`;
    const sold = await tx<{ product_id: string; n: number }[]>`
      select product_id, sum(-change)::int as n from stock_moves
      where bill_id = ${billId} and reason = 'SOLD' group by product_id order by product_id`;
    for (const s of sold) {
      if (s.n <= 0) continue;
      const [p] = await tx<{ stock: number }[]>`
        update products set stock = stock + ${s.n}::int, updated_at = now()
        where id = ${s.product_id} returning stock`;
      await tx`insert into stock_moves (salon_id, product_id, reason, change, stock_after, bill_id, created_by)
               values (${salonId}, ${s.product_id}, 'RETURNED', ${s.n}::int, ${p.stock}::int, ${billId}, ${actorId})`;
    }
    // Sessions this bill used go back on the client's package; plans it sold are cancelled.
    const used = await tx<{ holding_id: string; service_id: string; qty: number }[]>`
      update redemptions set voided_at = now()
      where bill_id = ${billId} and voided_at is null
      returning holding_id, service_id, qty`;
    for (const r of used)
      await tx`update holding_items set used = greatest(used - ${r.qty}::int, 0)
               where holding_id = ${r.holding_id} and service_id = ${r.service_id}`;
    await tx`update holdings set cancelled_at = now(), updated_at = now()
             where bill_id = ${billId} and cancelled_at is null`;
    // Points the bill earned are taken back and points it used are returned.
    await reverseBillPoints(tx, billId, actorId);
    return b;
  });
  if (bill && 'blocked' in bill) return { ok: false as const, error: bill.blocked };
  if (!bill) return { ok: false as const, error: 'This bill was not found or is already void.' };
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
  gstin: string | null;
  gstRate: number | null;
  billNo: number;
  paidAt: Date;
  customerName: string | null;
  stylistName: string | null;
  lines: { name: string; qty: number; unitPrice: number; discount: number; total: number }[];
  payments: { mode: PaymentMode; amount: number }[];
  subtotal: number;
  discount: number;
  /** Part of the discount that came from an offer or promo code. */
  offerName: string | null;
  offerCode: string | null;
  offerDiscount: number;
  /** Loyalty points used (₹1 each, inside discount) and earned on this bill. */
  pointsUsed: number;
  pointsEarned: number;
  total: number;
  tax: number;
  tip: number;
  paid: number;
  status: 'PAID' | 'PARTIAL' | 'DUE';
  voided: boolean;
}

export async function getReceipt(code: string): Promise<Receipt | null> {
  if (!/^[\w-]{8,20}$/.test(code)) return null;
  const [r] = await sql<Receipt[]>`
    select s.name as "salonName", s.address as "salonAddress", s.city as "salonCity",
           b.gstin, b.gst_rate::float8 as "gstRate",
           b.bill_no as "billNo", b.paid_at as "paidAt",
           b.offer_name as "offerName", b.offer_code as "offerCode", b.offer_discount as "offerDiscount",
           b.points_used as "pointsUsed", b.points_earned as "pointsEarned",
           nullif(c.name, 'Walk-in') as "customerName",
           (select string_agg(distinct split_part(coalesce(m.display_name, u.name), ' ', 1), ', ')
              from bill_items i join users u on u.id = i.staff_id
              left join salon_members m on m.salon_id = b.salon_id and m.user_id = i.staff_id
              where i.bill_id = b.id) as "stylistName",
           coalesce((select json_agg(json_build_object('name', i.name, 'qty', i.qty, 'unitPrice', i.unit_price,
                                                       'discount', i.discount, 'total', i.total) order by i.position)
                     from bill_items i where i.bill_id = b.id), '[]'::json) as lines,
           coalesce((select json_agg(json_build_object('mode', p.mode, 'amount', p.amount) order by p.paid_at)
                     from bill_payments p where p.bill_id = b.id), '[]'::json) as payments,
           b.subtotal, b.discount, b.total, b.tax, b.tip, b.paid, b.status,
           (b.voided_at is not null) as voided
    from bills b
    join salons s on s.id = b.salon_id
    left join customers c on c.id = b.customer_id
    where b.receipt_code = ${code}`;
  return r ?? null;
}
