import 'server-only';
import { sql } from './db';
import { offBlocks, type OffBlock } from './schedule';

/** Every visit on one day: walk-ins from the queue and (later) bookings from the app or phone. */

export interface DayVisit {
  id: string;
  token: number | null;
  status: string;
  source: string;
  customerId: string;
  customerName: string;
  customerPhone: string | null;
  stylistId: string | null;
  stylist: string | null;
  services: string[];
  serviceIds: string[];
  durationMin: number;
  price: number;
  /** When it starts or started (IST minutes since midnight are computed on the client). */
  start: Date;
  end: Date;
  checkedInAt: Date | null;
  billTotal: number | null;
  billMode: string | null;
  /** What the customer wrote when booking online. */
  note: string | null;
  /** The visit's day, "YYYY-MM-DD" in India time. */
  day: string;
  customerBlocked: boolean;
}

export interface DayStylist {
  userId: string;
  name: string;
}

export interface DayBook {
  date: string;
  /** Last day of the range (same as date for one day). */
  to: string;
  opensAt: string;
  closesAt: string;
  weeklyOff: number[];
  closedToday: boolean;
  visits: DayVisit[];
  stylists: DayStylist[];
  /** When people are off (time off, outside their own hours), per day. */
  off: OffBlock[];
}

export async function getDayBook(salonId: string, date: string): Promise<DayBook> {
  return getBook(salonId, date, date);
}

/** Every visit from `date` to `to` (inclusive), with the stylists who work or worked then. */
export async function getBook(salonId: string, date: string, to: string): Promise<DayBook> {
  const [[salon], visits, stylists] = await Promise.all([
    sql<{ opensAt: string; closesAt: string; closedToday: boolean; weeklyOff: number[] }[]>`
      select to_char(opens_at, 'HH24:MI') as "opensAt", to_char(closes_at, 'HH24:MI') as "closesAt",
             extract(dow from ${date}::date)::int = any(weekly_off::int[]) as "closedToday",
             weekly_off::int[] as "weeklyOff"
      from salons where id = ${salonId}`,
    sql<DayVisit[]>`
      select a.id, a.token, a.status, a.source, c.id as "customerId",
             c.name as "customerName", c.phone as "customerPhone",
             a.staff_id as "stylistId", coalesce(m.display_name, su.name) as stylist,
             coalesce((select array_agg(sv.name order by sv.name) from appointment_services x
                       join services sv on sv.id = x.service_id where x.appointment_id = a.id), '{}') as services,
             coalesce((select array_agg(x.service_id) from appointment_services x
                       where x.appointment_id = a.id), '{}') as "serviceIds",
             coalesce(a.duration_min, 30) as "durationMin", coalesce(a.price_inr, 0) as price,
             coalesce(a.started_at, a.starts_at) as start,
             coalesce(a.finished_at,
                      coalesce(a.started_at, a.starts_at) + make_interval(mins => coalesce(a.duration_min, 30))) as "end",
             a.checked_in_at as "checkedInAt",
             b.total as "billTotal", b.payment_mode as "billMode", a.customer_note as note,
             to_char(coalesce(a.service_date, (a.starts_at at time zone 'Asia/Kolkata')::date), 'YYYY-MM-DD') as day,
             (c.blocked_at is not null) as "customerBlocked"
      from appointments a
      join customers c on c.id = a.customer_id
      left join users su on su.id = a.staff_id
      left join salon_members m on m.salon_id = a.salon_id and m.user_id = a.staff_id
      left join bills b on b.appointment_id = a.id and b.voided_at is null
      where a.salon_id = ${salonId}
        and coalesce(a.service_date, (a.starts_at at time zone 'Asia/Kolkata')::date) between ${date}::date and ${to}::date
      order by coalesce(a.started_at, a.starts_at), a.token nulls last`,
    sql<DayStylist[]>`
      select m.user_id as "userId", split_part(coalesce(m.display_name, u.name, 'Stylist'), ' ', 1) as name
      from salon_members m join users u on u.id = m.user_id
      where m.salon_id = ${salonId}
        and ((m.serves_customers and m.removed_at is null)
             or m.user_id in (select staff_id from appointments
                              where salon_id = ${salonId} and staff_id is not null
                                and coalesce(service_date, (starts_at at time zone 'Asia/Kolkata')::date)
                                    between ${date}::date and ${to}::date))
      order by m.created_at`,
  ]);
  const dates: string[] = [];
  for (let d = date; d <= to && dates.length < 31;) {
    dates.push(d);
    const n = new Date(`${d}T00:00:00Z`);
    n.setUTCDate(n.getUTCDate() + 1);
    d = n.toISOString().slice(0, 10);
  }
  const off = await offBlocks(salonId, dates);
  return { date, to, ...salon, visits, stylists, off };
}

/** "YYYY-MM-DD" in India time. */
export function todayIST() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

export function parseDate(v: string | undefined): string {
  if (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))) return v;
  return todayIST();
}
