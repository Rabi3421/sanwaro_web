import 'server-only';
import { sql } from './db';
import { audit } from './audit';
import { maskPhone } from '@/lib/staff';

/**
 * What a team member sees in their staff dashboard. Front desk (RECEPTION) sees the whole
 * salon; everyone else (STAFF) only their own customers, with client phone numbers hidden.
 */

export interface Viewer {
  salonId: string;
  userId: string;
  role: 'RECEPTION' | 'STAFF';
}

const frontDesk = (v: Viewer) => v.role === 'RECEPTION';
const phoneFor = (v: Viewer, p: string | null) => (frontDesk(v) ? p : p ? maskPhone(p) : null);

export interface StaffBooking {
  id: string;
  startsAt: Date;
  endsAt: Date;
  status: string;
  source: string;
  customerId: string;
  client: string;
  phone: string | null;
  services: string;
  price: number;
  stylist: string | null;
  notes: string | null;
}

/** Bookings from `fromDay` (IST date) for `days` days: theirs, or the salon's for front desk. */
export async function staffBookings(v: Viewer, fromDay: string, days: number) {
  const rows = await sql<StaffBooking[]>`
    select a.id, a.starts_at as "startsAt", a.ends_at as "endsAt", a.status::text as status,
           a.source::text as source, a.customer_id as "customerId", c.name as client, c.phone,
           coalesce((select string_agg(sv.name, ', ' order by sv.name) from appointment_services x
                     join services sv on sv.id = x.service_id where x.appointment_id = a.id), '') as services,
           coalesce((select sum(x.price)::int from appointment_services x where x.appointment_id = a.id), 0) as price,
           split_part(coalesce(m.display_name, u.name), ' ', 1) as stylist, c.notes
    from appointments a
    join customers c on c.id = a.customer_id
    left join salon_members m on m.salon_id = a.salon_id and m.user_id = a.staff_id
    left join users u on u.id = a.staff_id
    where a.salon_id = ${v.salonId}
      ${frontDesk(v) ? sql`` : sql`and a.staff_id = ${v.userId}`}
      and a.source <> 'WALK_IN'
      and a.status in ('BOOKED', 'CONFIRMED', 'WAITING', 'IN_SERVICE', 'COMPLETED', 'NO_SHOW')
      and a.starts_at >= (${fromDay}::date)::timestamp at time zone 'Asia/Kolkata'
      and a.starts_at < ((${fromDay}::date + ${days}::int)::timestamp at time zone 'Asia/Kolkata')
    order by a.starts_at
    limit 300`;
  return rows.map((r) => ({ ...r, phone: phoneFor(v, r.phone) }));
}

/** Today in numbers, for one team member. */
export async function staffToday(v: Viewer, today: string) {
  const [r] = await sql<{ served: number; earned: number; booked: number; waiting: number }[]>`
    select
      (select count(*)::int from appointments a where a.salon_id = ${v.salonId} and a.staff_id = ${v.userId}
         and a.status = 'COMPLETED'
         and coalesce(a.finished_at, a.starts_at) >= (${today}::date)::timestamp at time zone 'Asia/Kolkata') as served,
      (select coalesce(sum(e.amount), 0)::int from staff_earnings e join bills b on b.id = e.bill_id
         where e.salon_id = ${v.salonId} and e.staff_id = ${v.userId} and b.voided_at is null
           and e.created_at >= (${today}::date)::timestamp at time zone 'Asia/Kolkata') as earned,
      (select count(*)::int from appointments a where a.salon_id = ${v.salonId} and a.staff_id = ${v.userId}
         and a.source <> 'WALK_IN' and a.status in ('BOOKED', 'CONFIRMED')
         and a.starts_at >= now()
         and a.starts_at < ((${today}::date + 1)::timestamp at time zone 'Asia/Kolkata')) as booked,
      (select count(*)::int from appointments a where a.salon_id = ${v.salonId} and a.staff_id = ${v.userId}
         and a.status = 'WAITING') as waiting`;
  return r;
}

export interface StaffClientRow {
  id: string;
  name: string;
  phone: string | null;
  visits: number;
  lastVisit: Date | null;
  hasNotes: boolean;
}

/** Clients they served (or all clients, for front desk), most recent first. */
export async function staffClients(v: Viewer, q = ''): Promise<StaffClientRow[]> {
  const term = q.trim().slice(0, 40);
  const digits = term.replace(/\D/g, '');
  const rows = await sql<StaffClientRow[]>`
    select c.id, c.name, c.phone,
      (select count(*)::int from appointments a where a.customer_id = c.id and a.status = 'COMPLETED'
         ${frontDesk(v) ? sql`` : sql`and a.staff_id = ${v.userId}`}) as visits,
      (select max(coalesce(a.finished_at, a.starts_at)) from appointments a where a.customer_id = c.id
         and a.status = 'COMPLETED' ${frontDesk(v) ? sql`` : sql`and a.staff_id = ${v.userId}`}) as "lastVisit",
      coalesce(c.notes, '') <> '' as "hasNotes"
    from customers c
    where c.salon_id = ${v.salonId}
      ${
        frontDesk(v)
          ? sql``
          : sql`and exists (select 1 from appointments a where a.customer_id = c.id and a.staff_id = ${v.userId}
                              and a.status in ('COMPLETED', 'IN_SERVICE', 'WAITING', 'BOOKED', 'CONFIRMED'))`
      }
      ${
        term
          ? sql`and (c.name ilike ${'%' + term + '%'}
                ${frontDesk(v) && digits.length >= 4 ? sql`or c.phone like ${'%' + digits + '%'}` : sql``})`
          : sql``
      }
    order by "lastVisit" desc nulls last, c.created_at desc
    limit 100`;
  return rows.map((r) => ({ ...r, phone: phoneFor(v, r.phone) }));
}

export interface StaffClientCard {
  id: string;
  name: string;
  phone: string | null;
  notes: string;
  notesUpdatedAt: Date | null;
  notesBy: string | null;
  visits: {
    id: string;
    date: Date;
    status: string;
    services: string;
    stylist: string | null;
    mine: boolean;
  }[];
}

/** One client: history at this salon and the team's notes. Staff only see clients they served. */
export async function staffClientCard(
  v: Viewer,
  customerId: string
): Promise<StaffClientCard | null> {
  const [c] = await sql<Omit<StaffClientCard, 'visits'>[]>`
    select c.id, c.name, c.phone, coalesce(c.notes, '') as notes, c.notes_updated_at as "notesUpdatedAt",
           split_part(u.name, ' ', 1) as "notesBy"
    from customers c left join users u on u.id = c.notes_updated_by
    where c.id = ${customerId} and c.salon_id = ${v.salonId}
      ${
        frontDesk(v)
          ? sql``
          : sql`and exists (select 1 from appointments a where a.customer_id = c.id and a.staff_id = ${v.userId})`
      }`;
  if (!c) return null;
  const visits = await sql<StaffClientCard['visits']>`
    select a.id, coalesce(a.finished_at, a.started_at, a.starts_at) as date, a.status::text as status,
      coalesce((select string_agg(sv.name, ', ' order by sv.name) from appointment_services x
                join services sv on sv.id = x.service_id where x.appointment_id = a.id), '') as services,
      split_part(coalesce(m.display_name, u.name), ' ', 1) as stylist,
      a.staff_id = ${v.userId} as mine
    from appointments a
    left join salon_members m on m.salon_id = a.salon_id and m.user_id = a.staff_id
    left join users u on u.id = a.staff_id
    where a.customer_id = ${customerId} and a.salon_id = ${v.salonId}
      and a.status in ('COMPLETED', 'BOOKED', 'CONFIRMED', 'NO_SHOW')
    order by date desc limit 50`;
  return { ...c, phone: phoneFor(v, c.phone), visits };
}

/** Team notes on a client (allergies, style, clipper number). Same rule as the card. */
export async function saveStaffClientNote(
  v: Viewer,
  customerId: string,
  raw: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const notes = String(raw ?? '').trim();
  if (notes.length > 1000) return { ok: false, error: 'Keep notes under 1,000 letters.' };
  const card = await staffClientCard(v, customerId);
  if (!card) return { ok: false, error: 'This client was not found.' };
  if (card.notes === notes) return { ok: true };
  await sql`
    update customers set notes = ${notes || null}, notes_updated_at = now(),
      notes_updated_by = ${v.userId}, updated_at = now()
    where id = ${customerId} and salon_id = ${v.salonId}`;
  await audit({
    actorId: v.userId,
    action: 'customer.notes_by_staff',
    targetType: 'customer',
    targetId: customerId,
    salonId: v.salonId,
  });
  return { ok: true };
}

/** Their own place on the team, for the profile page. */
export async function staffMe(v: Viewer) {
  const [r] = await sql<
    {
      jobTitle: string | null;
      staffCode: string | null;
      servesCustomers: boolean;
      since: Date;
    }[]
  >`select job_title as "jobTitle", staff_code as "staffCode", serves_customers as "servesCustomers",
           created_at as since
    from salon_members where salon_id = ${v.salonId} and user_id = ${v.userId}`;
  return r ?? null;
}
