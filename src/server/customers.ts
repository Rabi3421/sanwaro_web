import 'server-only';
import { z } from 'zod';
import { sql } from './db';
import { audit } from './audit';

/**
 * A salon's customers. Identity is the phone number per salon; walk-ins who gave no number
 * are one-off records and are only counted, not listed.
 */

export interface CustomerRow {
  id: string;
  name: string;
  phone: string;
  visits: number;
  spent: number;
  lastVisitAt: Date | null;
  firstVisitAt: Date | null;
  hasNotes: boolean;
}

export type CustomerSort = 'recent' | 'visits' | 'spent' | 'name';

export interface CustomerList {
  rows: CustomerRow[];
  total: number;
  newThisMonth: number;
  returning: number;
  anonymousVisits: number;
}

export async function listCustomers(
  salonId: string,
  opts: { q?: string; sort?: CustomerSort } = {}
): Promise<CustomerList> {
  const q = (opts.q ?? '').trim().slice(0, 40);
  const digits = q.replace(/\D/g, '');
  const like = `%${q.toLowerCase()}%`;
  const sort = opts.sort ?? 'recent';
  const order = {
    recent: sql`"lastVisitAt" desc nulls last`,
    visits: sql`visits desc, "lastVisitAt" desc nulls last`,
    spent: sql`spent desc, "lastVisitAt" desc nulls last`,
    name: sql`lower(name)`,
  }[sort];

  const [rows, [stats]] = await Promise.all([
    sql<CustomerRow[]>`
      with v as (
        select a.customer_id, count(*)::int as visits, coalesce(sum(b.total), 0)::int as spent,
               max(coalesce(a.finished_at, a.starts_at)) as last_at, min(coalesce(a.finished_at, a.starts_at)) as first_at
        from appointments a
        left join bills b on b.appointment_id = a.id and b.voided_at is null
        where a.salon_id = ${salonId} and a.status = 'COMPLETED'
        group by a.customer_id)
      select c.id, c.name, c.phone, coalesce(v.visits, 0) as visits, coalesce(v.spent, 0) as spent,
             coalesce(v.last_at, c.last_visit_at) as "lastVisitAt", v.first_at as "firstVisitAt",
             (coalesce(c.notes, '') <> '') as "hasNotes"
      from customers c left join v on v.customer_id = c.id
      where c.salon_id = ${salonId} and c.phone is not null
        and (${q} = '' or lower(c.name) like ${like} or (${digits} <> '' and c.phone like ${`%${digits}%`}))
      order by ${order}
      limit 300`,
    sql<Omit<CustomerList, 'rows'>[]>`
      with v as (
        select a.customer_id, count(*) as visits, min(coalesce(a.finished_at, a.starts_at)) as first_at
        from appointments a where a.salon_id = ${salonId} and a.status = 'COMPLETED' group by a.customer_id)
      select count(*) filter (where c.phone is not null)::int as total,
             count(*) filter (where c.phone is not null
               and v.first_at >= date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')::int as "newThisMonth",
             count(*) filter (where c.phone is not null and v.visits >= 2)::int as returning,
             coalesce(sum(v.visits) filter (where c.phone is null), 0)::int as "anonymousVisits"
      from customers c left join v on v.customer_id = c.id
      where c.salon_id = ${salonId}`,
  ]);
  return { rows, ...stats };
}

export interface CustomerVisit {
  id: string;
  date: Date;
  status: string;
  source: string;
  stylist: string | null;
  services: string[];
  total: number | null;
  mode: string | null;
  billNo: number | null;
  receiptCode: string | null;
}

export interface CustomerDetail {
  id: string;
  name: string;
  phone: string | null;
  notes: string;
  notesUpdatedAt: Date | null;
  notesBy: string | null;
  visits: CustomerVisit[];
  spent: number;
  favouriteStylist: string | null;
}

export async function getCustomer(
  salonId: string,
  customerId: string
): Promise<CustomerDetail | null> {
  const [c] = await sql<Omit<CustomerDetail, 'visits' | 'spent' | 'favouriteStylist'>[]>`
    select c.id, c.name, c.phone, coalesce(c.notes, '') as notes, c.notes_updated_at as "notesUpdatedAt",
           u.name as "notesBy"
    from customers c left join users u on u.id = c.notes_updated_by
    where c.id = ${customerId} and c.salon_id = ${salonId}`;
  if (!c) return null;
  const visits = await sql<CustomerVisit[]>`
    select a.id, coalesce(a.finished_at, a.started_at, a.starts_at) as date, a.status, a.source,
           split_part(coalesce(m.display_name, su.name), ' ', 1) as stylist,
           coalesce((select array_agg(sv.name order by sv.name) from appointment_services x
                     join services sv on sv.id = x.service_id where x.appointment_id = a.id), '{}') as services,
           b.total, b.payment_mode as mode, b.bill_no as "billNo", b.receipt_code as "receiptCode"
    from appointments a
    left join users su on su.id = a.staff_id
    left join salon_members m on m.salon_id = a.salon_id and m.user_id = a.staff_id
    left join bills b on b.appointment_id = a.id and b.voided_at is null
    where a.salon_id = ${salonId} and a.customer_id = ${customerId}
    order by coalesce(a.finished_at, a.started_at, a.starts_at) desc
    limit 100`;
  const done = visits.filter((v) => v.status === 'COMPLETED');
  const counts = new Map<string, number>();
  for (const v of done) if (v.stylist) counts.set(v.stylist, (counts.get(v.stylist) ?? 0) + 1);
  const fav = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return {
    ...c,
    visits,
    spent: done.reduce((a, v) => a + (v.total ?? 0), 0),
    favouriteStylist: fav && done.length >= 2 ? fav[0] : null,
  };
}

export const customerUpdate = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(60),
  notes: z.string().trim().max(1000, 'Keep notes under 1000 characters'),
});

export type CustomerResult =
  { ok: true } | { ok: false; error?: string; fieldErrors?: Record<string, string> };

/** Owner, reception and stylists can all keep notes; every change is audited. */
export async function updateCustomer(
  salonId: string,
  actorId: string,
  customerId: string,
  input: unknown
): Promise<CustomerResult> {
  const parsed = customerUpdate.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[i.path.join('.') || '_'] ??= i.message;
    return { ok: false, fieldErrors };
  }
  const d = parsed.data;
  const [row] = await sql<{ id: string }[]>`
    update customers set name = ${d.name},
      notes_updated_at = case when coalesce(notes, '') <> ${d.notes} then now() else notes_updated_at end,
      notes_updated_by = case when coalesce(notes, '') <> ${d.notes} then ${actorId}::uuid else notes_updated_by end,
      notes = ${d.notes || null}, updated_at = now()
    where id = ${customerId} and salon_id = ${salonId}
    returning id`;
  if (!row) return { ok: false, error: 'This customer was not found.' };
  await audit({
    actorId,
    action: 'customer.updated',
    targetType: 'customer',
    targetId: customerId,
    salonId,
    meta: { name: d.name },
  });
  return { ok: true };
}
