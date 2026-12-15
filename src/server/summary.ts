import 'server-only';
import { sql } from './db';

/**
 * Business summary for the owner's home page, over an inclusive India-date range.
 * Voided bills never count. Trends always show the 6 months ending with the range's last month.
 */

export interface Summary {
  from: string;
  to: string;
  money: { gross: number; discount: number; net: number; bills: number; avgBill: number };
  previousNet: number;
  visits: { total: number; completed: number; cancelled: number; walkIns: number };
  noShow: { count: number; due: number };
  clients: { unique: number; fresh: number };
  months: { month: string; revenue: number; bills: number }[];
  services: { name: string; count: number; revenue: number }[];
  stylists: { name: string; visits: number; revenue: number; commission: number }[];
  modes: { mode: string; revenue: number; bills: number }[];
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Clamp a requested range: valid dates, from <= to, at most a year. Defaults to the last 30 days. */
export function summaryRange(today: string, fromRaw?: string, toRaw?: string) {
  const ok = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
  const day = (base: string, n: number) => {
    const d = new Date(`${base}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return iso(d);
  };
  let to = ok(toRaw) ? toRaw! : today;
  if (to > today) to = today;
  let from = ok(fromRaw) ? fromRaw! : day(to, -29);
  if (from > to) from = to;
  if (from < day(to, -365)) from = day(to, -365);
  return { from, to };
}

export async function getSummary(salonId: string, from: string, to: string): Promise<Summary> {
  const len =
    Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5) + 1;
  const prevTo = new Date(`${from}T00:00:00Z`);
  prevTo.setUTCDate(prevTo.getUTCDate() - 1);
  const prevFrom = new Date(prevTo);
  prevFrom.setUTCDate(prevFrom.getUTCDate() - (len - 1));

  const live = sql`b.salon_id = ${salonId} and b.voided_at is null`;
  const inRange = sql`b.business_date between ${from}::date and ${to}::date`;

  const [[money], [prev], [visits], [clients], months, services, stylists, modes] =
    await Promise.all([
      sql<{ gross: number; discount: number; net: number; bills: number }[]>`
        select coalesce(sum(b.subtotal), 0)::int as gross, coalesce(sum(b.discount), 0)::int as discount,
               coalesce(sum(b.total), 0)::int as net, count(*)::int as bills
        from bills b where ${live} and ${inRange}`,
      sql<{ net: number }[]>`
        select coalesce(sum(b.total), 0)::int as net from bills b
        where ${live} and b.business_date between ${iso(prevFrom)}::date and ${iso(prevTo)}::date`,
      sql<
        {
          total: number;
          completed: number;
          cancelled: number;
          walkIns: number;
          noShows: number;
          due: number;
        }[]
      >`
        select count(*)::int as total,
               count(*) filter (where a.status = 'COMPLETED')::int as completed,
               count(*) filter (where a.status = 'CANCELLED')::int as cancelled,
               count(*) filter (where a.source = 'WALK_IN')::int as "walkIns",
               count(*) filter (where a.status = 'NO_SHOW')::int as "noShows",
               -- Bookings whose time came: the customer either showed up or did not.
               count(*) filter (where a.source <> 'WALK_IN' and a.status in ('COMPLETED', 'NO_SHOW'))::int as due
        from appointments a
        where a.salon_id = ${salonId} and a.service_date between ${from}::date and ${to}::date`,
      sql<{ unique: number; fresh: number }[]>`
        with seen as (
          select distinct c.id,
                 (select min(b2.business_date) from bills b2
                  where b2.customer_id = c.id and b2.voided_at is null) as first_day
          from bills b join customers c on c.id = b.customer_id
          where ${live} and ${inRange} and c.phone is not null)
        select count(*)::int as unique, count(*) filter (where first_day >= ${from}::date)::int as fresh
        from seen`,
      sql<{ month: string; revenue: number; bills: number }[]>`
        select to_char(m, 'YYYY-MM') as month, coalesce(sum(b.total), 0)::int as revenue, count(b.id)::int as bills
        from generate_series(date_trunc('month', ${to}::date) - interval '5 months',
                             date_trunc('month', ${to}::date), interval '1 month') m
        left join bills b on ${live} and date_trunc('month', b.business_date) = m
        group by m order by m`,
      sql<{ name: string; count: number; revenue: number }[]>`
        select sv.name, count(*)::int as count, sum(x.price)::int as revenue
        from bills b join appointment_services x on x.appointment_id = b.appointment_id
        join services sv on sv.id = x.service_id
        where ${live} and ${inRange} group by sv.name order by revenue desc, count desc limit 6`,
      sql<{ name: string; visits: number; revenue: number; commission: number }[]>`
        select coalesce(m.display_name, u.name, 'Stylist') as name, count(*)::int as visits,
               sum(b.total)::int as revenue,
               coalesce(sum((select sum(e.amount) from staff_earnings e
                             where e.bill_id = b.id and e.voided_at is null)), 0)::int as commission
        from bills b join appointments a on a.id = b.appointment_id
        join users u on u.id = a.staff_id
        left join salon_members m on m.salon_id = b.salon_id and m.user_id = a.staff_id
        where ${live} and ${inRange} group by 1 order by revenue desc limit 8`,
      sql<{ mode: string; revenue: number; bills: number }[]>`
        select b.payment_mode as mode, sum(b.total)::int as revenue, count(*)::int as bills
        from bills b where ${live} and ${inRange} group by b.payment_mode order by revenue desc`,
    ]);

  return {
    from,
    to,
    money: { ...money, avgBill: money.bills ? Math.round(money.net / money.bills) : 0 },
    previousNet: prev.net,
    visits: {
      total: visits.total,
      completed: visits.completed,
      cancelled: visits.cancelled,
      walkIns: visits.walkIns,
    },
    noShow: { count: visits.noShows, due: visits.due },
    clients,
    months,
    services,
    stylists,
    modes,
  };
}
