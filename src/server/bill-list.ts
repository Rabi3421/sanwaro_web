import 'server-only';
import { sql } from './db';

/** The owner's list of bills (Billing page and CSV export). Void bills stay listed, marked void. */

export type BillStatus = 'all' | 'paid' | 'void';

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
  subtotal: number;
  discount: number;
  total: number;
  mode: 'CASH' | 'UPI' | 'CARD';
  commission: number;
  voided: boolean;
  voidReason: string | null;
  voidedAt: Date | null;
  createdByName: string | null;
}

const isDate = (v?: string | null) =>
  !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

export function parseBillFilters(sp: Record<string, string | undefined>): BillFilters {
  const status = (['all', 'paid', 'void'] as const).find((s) => s === sp.status) ?? 'all';
  const mode = (['CASH', 'UPI', 'CARD'] as const).find((m) => m === sp.mode) ?? '';
  return {
    q: (sp.q ?? '').trim().slice(0, 60),
    from: isDate(sp.from) ? sp.from! : null,
    to: isDate(sp.to) ? sp.to! : null,
    status,
    mode,
  };
}

function where(salonId: string, f: BillFilters, withStatus = true) {
  const q = f.q.replace(/^#/, '');
  const digits = q.replace(/\D/g, '');
  return sql`
    b.salon_id = ${salonId}
    ${f.from ? sql`and b.business_date >= ${f.from}::date` : sql``}
    ${f.to ? sql`and b.business_date <= ${f.to}::date` : sql``}
    ${f.mode ? sql`and b.payment_mode = ${f.mode}` : sql``}
    ${
      withStatus && f.status === 'paid'
        ? sql`and b.voided_at is null`
        : withStatus && f.status === 'void'
          ? sql`and b.voided_at is not null`
          : sql``
    }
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
             coalesce(m.display_name, u.name) as "stylistName",
             coalesce((select array_agg(sv.name order by sv.name) from appointment_services x
                       join services sv on sv.id = x.service_id where x.appointment_id = b.appointment_id),
                      '{}') as items,
             b.subtotal, b.discount, b.total, b.payment_mode as mode,
             coalesce((select sum(e.amount) from staff_earnings e where e.bill_id = b.id and e.voided_at is null), 0)::int as commission,
             (b.voided_at is not null) as voided, b.void_reason as "voidReason", b.voided_at as "voidedAt",
             cu.name as "createdByName"
      from bills b
      left join customers c on c.id = b.customer_id
      left join appointments a on a.id = b.appointment_id
      left join users u on u.id = a.staff_id
      left join salon_members m on m.salon_id = b.salon_id and m.user_id = a.staff_id
      left join users cu on cu.id = b.created_by
      where ${where(salonId, f)}
      order by b.paid_at desc, b.bill_no desc
      limit ${limit} offset ${offset}`,
    // Tile counts ignore the status filter, so the tiles can act as that filter.
    sql<{ all: number; paid: number; void: number; collected: number; matching: number }[]>`
      select count(*)::int as all,
             count(*) filter (where b.voided_at is null)::int as paid,
             count(*) filter (where b.voided_at is not null)::int as void,
             coalesce(sum(b.total) filter (where b.voided_at is null), 0)::int as collected,
             count(*) filter (where ${
               f.status === 'paid'
                 ? sql`b.voided_at is null`
                 : f.status === 'void'
                   ? sql`b.voided_at is not null`
                   : sql`true`
             })::int as matching
      from bills b left join customers c on c.id = b.customer_id
      where ${where(salonId, f, false)}`,
  ]);
  return { rows, counts };
}
