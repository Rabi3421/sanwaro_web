import 'server-only';
import { sql } from './db';

/** The owner's list of bills (Billing page and CSV export). Void bills stay listed, marked void. */

export type BillStatus = 'all' | 'paid' | 'due' | 'void';

export interface BillFilters {
  q: string;
  from: string | null;
  to: string | null;
  status: BillStatus;
  mode: '' | 'CASH' | 'UPI' | 'CARD';
}

export interface BillRow {
  id: string;
  billNo: number;
  receiptCode: string | null;
  paidAt: Date;
  customerName: string | null;
  customerPhone: string | null;
  stylistName: string | null;
  items: string[];
  lines: {
    name: string;
    kind: 'SERVICE' | 'ITEM' | 'PACKAGE';
    qty: number;
    unitPrice: number;
    discount: number;
    total: number;
    tax: number;
    stylist: string | null;
  }[];
  payments: {
    mode: 'CASH' | 'UPI' | 'CARD';
    amount: number;
    paidAt: string;
    reference: string | null;
  }[];
  subtotal: number;
  discount: number;
  total: number;
  tax: number;
  tip: number;
  paid: number;
  balance: number;
  status: 'PAID' | 'PARTIAL' | 'DUE';
  gstin: string | null;
  /** The offer or promo code used; its amount is inside discount. */
  offer: string | null;
  offerDiscount: number;
  /** Loyalty points used, ₹1 each, inside discount. */
  pointsUsed: number;
  mode: 'CASH' | 'UPI' | 'CARD' | null;
  commission: number;
  voided: boolean;
  voidReason: string | null;
  voidedAt: Date | null;
  createdByName: string | null;
}

const isDate = (v?: string | null) =>
  !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

export function parseBillFilters(sp: Record<string, string | undefined>): BillFilters {
  const status = (['all', 'paid', 'due', 'void'] as const).find((s) => s === sp.status) ?? 'all';
  const mode = (['CASH', 'UPI', 'CARD'] as const).find((m) => m === sp.mode) ?? '';
  return {
    q: (sp.q ?? '').trim().slice(0, 60),
    from: isDate(sp.from) ? sp.from! : null,
    to: isDate(sp.to) ? sp.to! : null,
    status,
    mode,
  };
}

function statusCond(s: BillStatus) {
  if (s === 'paid') return sql`(b.voided_at is null and b.status = 'PAID')`;
  if (s === 'due') return sql`(b.voided_at is null and b.status <> 'PAID')`;
  if (s === 'void') return sql`b.voided_at is not null`;
  return sql`true`;
}

function where(salonId: string, f: BillFilters, withStatus = true) {
  const q = f.q.replace(/^#/, '');
  const digits = q.replace(/\D/g, '');
  return sql`
    b.salon_id = ${salonId}
    ${f.from ? sql`and b.business_date >= ${f.from}::date` : sql``}
    ${f.to ? sql`and b.business_date <= ${f.to}::date` : sql``}
    ${f.mode ? sql`and exists (select 1 from bill_payments p where p.bill_id = b.id and p.mode = ${f.mode})` : sql``}
    ${withStatus && f.status !== 'all' ? sql`and ${statusCond(f.status)}` : sql``}
    ${
      q
        ? sql`and (c.name ilike ${'%' + q + '%'}
                  ${digits.length >= 3 ? sql`or c.phone like ${'%' + digits + '%'}` : sql``}
                  ${/^\d{1,9}$/.test(q) ? sql`or b.bill_no = ${Number(q)}` : sql``})`
        : sql``
    }`;
}

export const PAGE_SIZE = 25;

export async function listBills(salonId: string, f: BillFilters, page = 1, limit = PAGE_SIZE) {
  const offset = (Math.max(1, page) - 1) * limit;
  const [rows, [counts]] = await Promise.all([
    sql<BillRow[]>`
      select b.id, b.bill_no as "billNo", b.receipt_code as "receiptCode", b.paid_at as "paidAt",
             nullif(c.name, 'Walk-in') as "customerName", c.phone as "customerPhone",
             (select string_agg(distinct coalesce(im.display_name, iu.name), ', ')
                from bill_items i join users iu on iu.id = i.staff_id
                left join salon_members im on im.salon_id = i.salon_id and im.user_id = i.staff_id
                where i.bill_id = b.id) as "stylistName",
             coalesce((select array_agg(i.name order by i.position) from bill_items i where i.bill_id = b.id),
                      '{}') as items,
             coalesce((select json_agg(json_build_object(
                         'name', i.name, 'kind', i.kind, 'qty', i.qty, 'unitPrice', i.unit_price,
                         'discount', i.discount, 'total', i.total, 'tax', i.tax,
                         'stylist', coalesce(im.display_name, iu.name)) order by i.position)
                       from bill_items i left join users iu on iu.id = i.staff_id
                       left join salon_members im on im.salon_id = i.salon_id and im.user_id = i.staff_id
                       where i.bill_id = b.id), '[]'::json) as lines,
             coalesce((select json_agg(json_build_object('mode', p.mode, 'amount', p.amount,
                                                         'paidAt', p.paid_at, 'reference', p.reference)
                                       order by p.paid_at)
                       from bill_payments p where p.bill_id = b.id), '[]'::json) as payments,
             b.subtotal, b.discount, b.total, b.tax, b.tip, b.paid, (b.total + b.tip - b.paid) as balance,
             b.status, b.gstin, b.payment_mode as mode,
             coalesce(b.offer_code, b.offer_name) as offer, b.offer_discount as "offerDiscount",
             b.points_used as "pointsUsed",
             coalesce((select sum(e.amount) from staff_earnings e where e.bill_id = b.id and e.voided_at is null), 0)::int as commission,
             (b.voided_at is not null) as voided, b.void_reason as "voidReason", b.voided_at as "voidedAt",
             cu.name as "createdByName"
      from bills b
      left join customers c on c.id = b.customer_id
      left join users cu on cu.id = b.created_by
      where ${where(salonId, f)}
      order by b.paid_at desc, b.bill_no desc
      limit ${limit} offset ${offset}`,
    // Tile counts ignore the status filter, so the tiles can act as that filter.
    sql<
      {
        all: number;
        paid: number;
        due: number;
        void: number;
        collected: number;
        outstanding: number;
        matching: number;
      }[]
    >`
      select count(*)::int as all,
             count(*) filter (where ${statusCond('paid')})::int as paid,
             count(*) filter (where ${statusCond('due')})::int as due,
             count(*) filter (where ${statusCond('void')})::int as void,
             coalesce(sum(b.paid) filter (where b.voided_at is null), 0)::int as collected,
             coalesce(sum(b.total + b.tip - b.paid) filter (where b.voided_at is null), 0)::int as outstanding,
             count(*) filter (where ${statusCond(f.status)})::int as matching
      from bills b left join customers c on c.id = b.customer_id
      where ${where(salonId, f, false)}`,
  ]);
  return { rows, counts };
}
