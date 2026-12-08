import 'server-only';
import { sql } from './db';

/** Owner analytics over a date range (India dates, inclusive). Voided bills never count. */

export type RangeKey = '7d' | '30d' | 'month' | 'last-month';

export const RANGES: { value: RangeKey; label: string }[] = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
];

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** from/to (inclusive) for a range, and the same-length period just before it. */
export function rangeDates(key: RangeKey, today: string) {
  const t = new Date(`${today}T00:00:00Z`);
  const day = (n: number) => {
    const d = new Date(t);
    d.setUTCDate(d.getUTCDate() + n);
    return d;
  };
  let from: Date;
  let to: Date;
  if (key === '7d') [from, to] = [day(-6), t];
  else if (key === '30d') [from, to] = [day(-29), t];
  else if (key === 'month')
    [from, to] = [new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1)), t];
  else {
    from = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - 1, 1));
    to = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 0));
  }
  const len = Math.round((to.getTime() - from.getTime()) / 864e5) + 1;
  const prevTo = new Date(from);
  prevTo.setUTCDate(prevTo.getUTCDate() - 1);
  const prevFrom = new Date(prevTo);
  prevFrom.setUTCDate(prevFrom.getUTCDate() - (len - 1));
  return { from: iso(from), to: iso(to), prevFrom: iso(prevFrom), prevTo: iso(prevTo), days: len };
}

export interface Analytics {
  from: string;
  to: string;
  totals: { revenue: number; bills: number; discount: number; avgBill: number };
  previous: { revenue: number; bills: number };
  daily: { date: string; revenue: number; bills: number }[];
  modes: { mode: string; revenue: number; bills: number }[];
  services: { name: string; count: number; revenue: number }[];
  stylists: { name: string; services: number; revenue: number }[];
  hours: { hour: number; visits: number }[];
  weekdays: { dow: number; visits: number }[];
  customers: { newCount: number; returningCount: number; anonymous: number };
  avgWaitMin: number | null;
  missed: number;
}

export async function getAnalytics(
  salonId: string,
  key: RangeKey,
  today: string
): Promise<Analytics> {
  const r = rangeDates(key, today);
  const live = sql`b.salon_id = ${salonId} and b.voided_at is null`;
  const inRange = sql`b.business_date between ${r.from}::date and ${r.to}::date`;

  const [
    [totals],
    [previous],
    daily,
    modes,
    services,
    stylists,
    hours,
    weekdays,
    [customers],
    [wait],
  ] = await Promise.all([
    sql<{ revenue: number; bills: number; discount: number }[]>`
        select coalesce(sum(b.total), 0)::int as revenue, count(*)::int as bills,
               coalesce(sum(b.discount), 0)::int as discount
        from bills b where ${live} and ${inRange}`,
    sql<{ revenue: number; bills: number }[]>`
        select coalesce(sum(b.total), 0)::int as revenue, count(*)::int as bills
        from bills b where ${live} and b.business_date between ${r.prevFrom}::date and ${r.prevTo}::date`,
    sql<{ date: string; revenue: number; bills: number }[]>`
        select to_char(d, 'YYYY-MM-DD') as date, coalesce(sum(b.total), 0)::int as revenue, count(b.id)::int as bills
        from generate_series(${r.from}::date, ${r.to}::date, interval '1 day') d
        left join bills b on b.business_date = d::date and ${live}
        group by d order by d`,
    sql<{ mode: string; revenue: number; bills: number }[]>`
        select b.payment_mode as mode, sum(b.total)::int as revenue, count(*)::int as bills
        from bills b where ${live} and ${inRange} group by b.payment_mode order by revenue desc`,
    sql<{ name: string; count: number; revenue: number }[]>`
        select sv.name, count(*)::int as count, sum(x.price)::int as revenue
        from bills b join appointment_services x on x.appointment_id = b.appointment_id
        join services sv on sv.id = x.service_id
        where ${live} and ${inRange} group by sv.name order by revenue desc, count desc limit 8`,
    sql<{ name: string; services: number; revenue: number }[]>`
        select coalesce(m.display_name, u.name, 'Stylist') as name, count(*)::int as services,
               sum(b.total)::int as revenue
        from bills b join appointments a on a.id = b.appointment_id
        join users u on u.id = a.staff_id
        left join salon_members m on m.salon_id = b.salon_id and m.user_id = a.staff_id
        where ${live} and ${inRange} group by 1 order by revenue desc`,
    sql<{ hour: number; visits: number }[]>`
        select extract(hour from b.paid_at at time zone 'Asia/Kolkata')::int as hour, count(*)::int as visits
        from bills b where ${live} and ${inRange} group by 1 order by 1`,
    sql<{ dow: number; visits: number }[]>`
        select extract(dow from b.business_date)::int as dow, count(*)::int as visits
        from bills b where ${live} and ${inRange} group by 1 order by 1`,
    sql<{ newCount: number; returningCount: number; anonymous: number }[]>`
        with visitors as (
          select distinct c.id, c.phone,
                 (select min(a2.service_date) from appointments a2
                  where a2.customer_id = c.id and a2.status = 'COMPLETED') as first_day
          from bills b join customers c on c.id = b.customer_id
          where ${live} and ${inRange})
        select count(*) filter (where phone is not null and first_day >= ${r.from}::date)::int as "newCount",
               count(*) filter (where phone is not null and first_day < ${r.from}::date)::int as "returningCount",
               count(*) filter (where phone is null)::int as anonymous
        from visitors`,
    sql<{ avg: number | null; missed: number }[]>`
        select round(avg(extract(epoch from (a.started_at - a.checked_in_at)) / 60)
                 filter (where a.started_at is not null and a.checked_in_at is not null))::int as avg,
               count(*) filter (where a.status in ('CANCELLED', 'NO_SHOW'))::int as missed
        from appointments a
        where a.salon_id = ${salonId} and a.service_date between ${r.from}::date and ${r.to}::date`,
  ]);

  return {
    from: r.from,
    to: r.to,
    totals: { ...totals, avgBill: totals.bills ? Math.round(totals.revenue / totals.bills) : 0 },
    previous,
    daily,
    modes,
    services,
    stylists,
    hours,
    weekdays,
    customers,
    avgWaitMin: wait.avg,
    missed: wait.missed,
  };
}
