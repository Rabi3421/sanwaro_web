import 'server-only';
import { z } from 'zod';
import { sql, takeTurns } from './db';
import { takingNew } from './subscription';
import { audit } from './audit';
import { appUrl, sendSms } from './notify';
import { offBlocks } from './schedule';
import { onBookingConfirmed } from './wa';
import type { SessionUser } from './auth/session';
import {
  RADIUS_KM,
  bookingDays,
  buildSlots,
  istInstant,
  minutesLabel,
  openNow,
  shortDay,
  type BusyTime,
  type Slot,
} from '@/lib/slots';

/** Customer side: find salons within 50 km, see one, book a time, manage bookings. */

const ID = /^[0-9a-f-]{36}$/i;
const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export type Serves = 'MEN' | 'WOMEN' | 'UNISEX';

// ------------------------------------------------------------------ discovery

export interface NearbySalon {
  id: string;
  slug: string;
  name: string;
  category: string;
  genderType: Serves;
  city: string;
  address: string;
  coverImage: string | null;
  opensAt: string;
  closesAt: string;
  weeklyOff: number[];
  km: number;
  lat: number;
  lng: number;
  fromPrice: number | null;
  bookable: boolean;
  openNow: boolean;
}

export type NearbySort = 'near' | 'price';

export async function listNearby(opts: {
  lat: number;
  lng: number;
  q?: string;
  serves?: Serves | null;
  open?: boolean;
  sort?: NearbySort;
}): Promise<NearbySalon[]> {
  const q = (opts.q ?? '').trim();
  const rows = await sql<Omit<NearbySalon, 'openNow'>[]>`
    with here as (select ST_SetSRID(ST_MakePoint(${opts.lng}, ${opts.lat}), 4326)::geography as g)
    select s.id, s.slug, s.name, s.category, s.gender_type as "genderType", s.city, s.address,
           s.cover_image as "coverImage",
           to_char(s.opens_at, 'HH24:MI') as "opensAt", to_char(s.closes_at, 'HH24:MI') as "closesAt",
           s.weekly_off::int[] as "weeklyOff",
           round((ST_Distance(s.location, here.g) / 1000)::numeric, 1)::float8 as km,
           ST_Y(s.location::geometry) as lat, ST_X(s.location::geometry) as lng,
           (select min(price) from services where salon_id = s.id and active)::int as "fromPrice",
           exists (select 1 from salon_members m join users u on u.id = m.user_id
                   where m.salon_id = s.id and m.active and m.removed_at is null
                     and m.serves_customers and u.status = 'ACTIVE') and ${takingNew(sql`s.id`)} as bookable
    from salons s, here
    where s.status = 'ACTIVE' and s.location is not null
      and ST_DWithin(s.location, here.g, ${RADIUS_KM * 1000})
      and ${
        q
          ? sql`(s.name ilike ${like(q)} or exists (select 1 from services sv
                  where sv.salon_id = s.id and sv.active and sv.name ilike ${like(q)}))`
          : sql`true`
      }
      and ${opts.serves ? sql`s.gender_type in (${opts.serves}, 'UNISEX')` : sql`true`}
    order by km
    limit 100`;
  const now = Date.now();
  let list = rows.map((r) => ({
    ...r,
    openNow: openNow(r.opensAt, r.closesAt, r.weeklyOff, now),
  }));
  if (opts.open) list = list.filter((r) => r.openNow);
  if (opts.sort === 'price')
    list = [...list].sort((a, b) => (a.fromPrice ?? 1e9) - (b.fromPrice ?? 1e9) || a.km - b.km);
  return list;
}

export interface Place {
  label: string;
  lat: number;
  lng: number;
}

/** Cities that have salons on Sanwaro, busiest first (used as quick picks). */
export async function cityCenters(): Promise<(Place & { salons: number })[]> {
  return sql<(Place & { salons: number })[]>`
    select city as label, count(*)::int as salons,
           avg(ST_Y(location::geometry)) as lat, avg(ST_X(location::geometry)) as lng
    from salons where status = 'ACTIVE' and location is not null
    group by city order by count(*) desc, city limit 8`;
}

/**
 * A city name or 6-digit pincode → a point, using the salons we already know about.
 * No outside geocoding service is needed.
 */
export async function findPlace(text: string): Promise<Place | null> {
  const t = text.trim().slice(0, 60);
  if (!t) return null;
  const pin = t.replace(/\s/g, '');
  const tries = /^\d{6}$/.test(pin)
    ? [sql`pincode = ${pin}`, sql`pincode like ${pin.slice(0, 3) + '%'}`]
    : [sql`lower(city) = lower(${t})`, sql`city ilike ${t.replace(/[\\%_]/g, '') + '%'}`];
  for (const cond of tries) {
    const [p] = await sql<{ city: string; lat: number | null; lng: number | null }[]>`
      select min(city) as city, avg(ST_Y(location::geometry)) as lat, avg(ST_X(location::geometry)) as lng
      from salons where status = 'ACTIVE' and location is not null and ${cond}`;
    if (p?.lat != null && p.lng != null)
      return { label: /^\d{6}$/.test(pin) ? pin : p.city, lat: p.lat, lng: p.lng };
  }
  return null;
}

// ------------------------------------------------------------------ salon page

export interface PublicSalon {
  id: string;
  slug: string;
  name: string;
  category: string;
  genderType: Serves;
  description: string | null;
  phone: string | null;
  address: string;
  city: string;
  pincode: string | null;
  lat: number | null;
  lng: number | null;
  opensAt: string;
  closesAt: string;
  weeklyOff: number[];
  photos: { id: string; kind: string }[];
  coverImage: string | null;
  /** category = the salon's own top category name (menu heading). */
  services: {
    id: string;
    name: string;
    category: string;
    price: number;
    mrp: number | null;
    durationMin: number;
    photoId: string | null;
  }[];
  stylists: { id: string; name: string }[];
  openNow: boolean;
}

export async function getPublicSalon(slug: string): Promise<PublicSalon | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const [s] = await sql<Omit<PublicSalon, 'services' | 'stylists' | 'openNow'>[]>`
    select id, slug, name, category, gender_type as "genderType", description, phone, address, city,
           pincode, ST_Y(location::geometry) as lat, ST_X(location::geometry) as lng,
           to_char(opens_at, 'HH24:MI') as "opensAt", to_char(closes_at, 'HH24:MI') as "closesAt",
           weekly_off::int[] as "weeklyOff", photos, cover_image as "coverImage"
    from salons where slug = ${slug} and status = 'ACTIVE'`;
  if (!s) return null;
  const [services, stylists] = await Promise.all([
    sql<PublicSalon['services']>`
      select x.id, x.name, coalesce(top.name, x.category) as category, x.price, x.mrp,
             x.duration_min as "durationMin", x.photo_id as "photoId"
      from services x
      left join service_categories c on c.id = x.category_id
      left join service_categories top on top.id = coalesce(c.parent_id, c.id)
      where x.salon_id = ${s.id} and x.active
      order by top.position nulls last, top.name, x.price, x.name`,
    bookableStylists(s.id),
  ]);
  return { ...s, services, stylists, openNow: openNow(s.opensAt, s.closesAt, s.weeklyOff) };
}

/** People customers can book: stylists (and owners who serve), active accounts only. First names shown. */
export async function bookableStylists(salonId: string) {
  return sql<{ id: string; name: string }[]>`
    select m.user_id as id, split_part(coalesce(m.display_name, u.name, 'Stylist'), ' ', 1) as name
    from salon_members m join users u on u.id = m.user_id
    where m.salon_id = ${salonId} and m.active and m.removed_at is null and m.serves_customers
      and u.status = 'ACTIVE' and ${takingNew(sql`${salonId}::uuid`)}
    order by m.created_at`;
}

// ------------------------------------------------------------------ slots

export async function salonForBooking(salonId: string) {
  const [s] = await sql<
    {
      id: string;
      name: string;
      slug: string;
      phone: string | null;
      opensAt: string;
      closesAt: string;
      weeklyOff: number[];
    }[]
  >`
    select id, name, slug, phone, to_char(opens_at, 'HH24:MI') as "opensAt",
           to_char(closes_at, 'HH24:MI') as "closesAt", weekly_off::int[] as "weeklyOff"
    from salons where id = ${salonId} and status = 'ACTIVE' and ${takingNew(sql`${salonId}::uuid`)}`;
  return s ?? null;
}

/** Stylists' booked and in-chair times on a day; `exceptId` leaves out a booking being moved. */
export async function busyOn(
  salonId: string,
  date: string,
  exceptId: string | null = null
): Promise<BusyTime[]> {
  const rows = await sql<{ staffId: string; start: Date; end: Date }[]>`
    select staff_id as "staffId", coalesce(started_at, starts_at) as start,
           greatest(ends_at, coalesce(started_at, starts_at) + make_interval(mins => duration_min)) as "end"
    from appointments
    where salon_id = ${salonId} and staff_id is not null
      and status in ('BOOKED', 'CONFIRMED', 'IN_SERVICE')
      and (${exceptId}::uuid is null or id <> ${exceptId}::uuid)
      and coalesce(service_date, (starts_at at time zone 'Asia/Kolkata')::date) = ${date}::date`;
  const booked = rows.map((r) => ({
    staffId: r.staffId,
    start: r.start.getTime(),
    end: r.end.getTime(),
  }));
  // Outside someone's own hours, and their time off, they can't be booked either.
  const off = (await offBlocks(salonId, [date])).map((b) => ({
    staffId: b.staffId,
    start: istInstant(date, b.from),
    end: istInstant(date, b.to),
    off: true,
  }));
  return [...booked, ...off];
}

export async function chosenServices(salonId: string, serviceIds: string[]) {
  const ids = [...new Set(serviceIds)].filter((i) => ID.test(i));
  if (ids.length === 0) return null;
  const rows = await sql<{ id: string; name: string; price: number; durationMin: number }[]>`
    select id, name, price, duration_min as "durationMin" from services
    where salon_id = ${salonId} and active and id = any(${ids}::uuid[]) order by name`;
  return rows.length === ids.length ? rows : null;
}

export type SlotsResult =
  { ok: true; slots: Slot[]; closed: boolean; durationMin: number } | { ok: false; error: string };

export async function getSlots(
  salonId: string,
  date: string,
  serviceIds: string[],
  staffId: string | null
): Promise<SlotsResult> {
  const salon = await salonForBooking(salonId);
  if (!salon) return { ok: false, error: 'This salon is not taking bookings right now.' };
  const day = bookingDays(salon.weeklyOff).find((d) => d.date === date);
  if (!day) return { ok: false, error: 'Pick a day in the next week.' };
  const services = await chosenServices(salonId, serviceIds);
  if (!services) return { ok: false, error: 'Some services are no longer offered. Pick again.' };
  const stylists = await bookableStylists(salonId);
  const ids = staffId
    ? stylists.filter((s) => s.id === staffId).map((s) => s.id)
    : stylists.map((s) => s.id);
  if (staffId && ids.length === 0)
    return { ok: false, error: 'That stylist isn’t taking bookings.' };
  const durationMin = services.reduce((a, s) => a + s.durationMin, 0);
  const slots = buildSlots({
    date,
    opensAt: salon.opensAt,
    closesAt: salon.closesAt,
    weeklyOff: salon.weeklyOff,
    durationMin,
    stylistIds: ids,
    busy: await busyOn(salonId, date),
  });
  return { ok: true, slots, closed: day.closed, durationMin };
}

// ------------------------------------------------------------------ booking

export const bookingInput = z.object({
  salonId: z.string().regex(ID),
  serviceIds: z.array(z.string().regex(ID)).min(1, 'Pick at least one service.').max(8),
  staffId: z.string().regex(ID).nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  minutes: z
    .number()
    .int()
    .min(0)
    .max(24 * 60),
  name: z.string().trim().max(60).optional().default(''),
  note: z.string().trim().max(200, 'Keep the note under 200 characters.').optional().default(''),
});

const MAX_UPCOMING_PER_SALON = 2;
const MAX_UPCOMING_TOTAL = 5;

export type BookingResult = { ok: true; id: string } | { ok: false; error: string; field?: string };

export async function createBooking(user: SessionUser, input: unknown): Promise<BookingResult> {
  const parsed = bookingInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;

  const name = (user.name ?? d.name).trim();
  if (name.length < 2) return { ok: false, error: 'Tell the salon your name.', field: 'name' };

  const salon = await salonForBooking(d.salonId);
  if (!salon) return { ok: false, error: 'This salon is not taking bookings right now.' };
  if (
    (
      await sql`select 1 from salon_members where salon_id = ${d.salonId} and user_id = ${user.id} and active and removed_at is null`
    ).length
  )
    return { ok: false, error: 'You work at this salon, so you can’t book it as a customer.' };

  const [blocked] = await sql`
    select 1 from customers
    where salon_id = ${d.salonId} and (user_id = ${user.id} or phone = ${user.phone}) and blocked_at is not null
    limit 1`;
  if (blocked)
    return {
      ok: false,
      error: `${salon.name} isn’t taking online bookings from this account. Please call the salon.`,
    };

  const [{ here, total }] = await sql<{ here: number; total: number }[]>`
    select count(*) filter (where a.salon_id = ${d.salonId})::int as here, count(*)::int as total
    from appointments a join customers c on c.id = a.customer_id
    where (c.user_id = ${user.id} or c.phone = ${user.phone})
      and a.status in ('BOOKED', 'CONFIRMED') and a.ends_at > now()`;
  if (here >= MAX_UPCOMING_PER_SALON)
    return {
      ok: false,
      error: `You already have ${here} upcoming bookings at ${salon.name}. Cancel one to book another.`,
    };
  if (total >= MAX_UPCOMING_TOTAL)
    return {
      ok: false,
      error: `You can have up to ${MAX_UPCOMING_TOTAL} upcoming bookings at a time.`,
    };

  const res = await getSlots(d.salonId, d.date, d.serviceIds, d.staffId);
  if (!res.ok) return res;
  const slot = res.slots.find((s) => s.minutes === d.minutes);
  if (!slot) return { ok: false, error: 'That time is no longer free. Pick another time.' };
  const services = (await chosenServices(d.salonId, d.serviceIds))!;
  const price = services.reduce((a, s) => a + s.price, 0);
  const startsAt = new Date(istInstant(d.date, d.minutes));
  const endsAt = new Date(startsAt.getTime() + res.durationMin * 60_000);

  // "Any stylist": whoever free has the fewest bookings that day, so work is shared.
  const busy = await busyOn(d.salonId, d.date);
  const candidates = d.staffId
    ? [d.staffId]
    : [...slot.free].sort(
        (a, b) =>
          busy.filter((x) => x.staffId === a && !x.off).length -
          busy.filter((x) => x.staffId === b && !x.off).length
      );

  let id: string | null = null;
  let staffId: string | null = null;
  for (const candidate of candidates) {
    try {
      id = await sql.begin(async (tx) => {
        await takeTurns(tx, `chair:${candidate}`);
        const [c] = await tx<{ id: string }[]>`
          insert into customers (salon_id, phone, name, user_id)
          values (${d.salonId}, ${user.phone}, ${name}, ${user.id})
          on conflict (salon_id, phone) where phone is not null
          do update set user_id = ${user.id}, updated_at = now(),
                        name = case when customers.name in ('Walk-in', '') then excluded.name else customers.name end
          returning id`;
        const [a] = await tx<{ id: string }[]>`
          insert into appointments (salon_id, customer_id, staff_id, starts_at, ends_at, status, source,
                                    service_date, duration_min, price_inr, customer_note, created_by)
          values (${d.salonId}, ${c.id}, ${candidate}, ${startsAt}, ${endsAt}, 'BOOKED', 'APP',
                  ${d.date}::date, ${res.durationMin}::int, ${price}::int, ${d.note || null}, ${user.id})
          returning id`;
        for (const s of services)
          await tx`insert into appointment_services (appointment_id, service_id, price) values (${a.id}, ${s.id}, ${s.price}::int)`;
        return a.id;
      });
      staffId = candidate;
      break;
    } catch (e) {
      if ((e as { code?: string }).code !== '23P01') throw e; // exclusion: someone took it first
    }
  }
  if (!id || !staffId)
    return { ok: false, error: 'Someone just booked that time. Pick another time.' };

  if (!user.name)
    await sql`update users set name = ${name}, updated_at = now() where id = ${user.id} and name is null`;
  await audit({
    actorId: user.id,
    action: 'booking.created',
    targetType: 'appointment',
    targetId: id,
    salonId: d.salonId,
    meta: { date: d.date, time: minutesLabel(d.minutes), price },
  });

  const [stylist] = await sql<{ name: string; phone: string }[]>`
    select split_part(coalesce(m.display_name, u.name, 'Stylist'), ' ', 1) as name, u.phone
    from salon_members m join users u on u.id = m.user_id
    where m.salon_id = ${d.salonId} and m.user_id = ${staffId}`;
  const when = `${shortDay(d.date)}, ${minutesLabel(d.minutes)}`;
  const what = services.map((s) => s.name).join(', ');
  await notify([
    [
      user.phone,
      `Booked at ${salon.name}: ${when} with ${stylist?.name ?? 'a stylist'}. ${what}, ₹${price}. Details or cancel: ${appUrl(`/bookings/${id}`)}`,
    ],
    [stylist?.phone, `New booking ${when}: ${name}, ${what}.`],
    [
      salon.phone !== stylist?.phone ? salon.phone : null,
      `New booking ${when} with ${stylist?.name ?? 'a stylist'}: ${name}, ${what}, ₹${price}.`,
    ],
  ]);
  await onBookingConfirmed(id);
  return { ok: true, id };
}

async function notify(messages: [string | null | undefined, string][]) {
  for (const [to, body] of messages) {
    if (!to) continue;
    try {
      await sendSms(to, body);
    } catch (e) {
      console.error('booking sms failed', e);
    }
  }
}

// ------------------------------------------------------------------ my bookings

export interface MyBooking {
  id: string;
  status: string;
  source: string;
  startsAt: Date;
  endsAt: Date;
  date: string;
  durationMin: number;
  price: number;
  note: string | null;
  salonName: string;
  salonSlug: string;
  salonStatus: string;
  salonPhone: string | null;
  address: string;
  city: string;
  lat: number | null;
  lng: number | null;
  stylist: string | null;
  services: string[];
  billTotal: number | null;
  receiptCode: string | null;
  cancelledByMe: boolean;
}

const myBookingColumns = sql`
  a.id, a.status, a.source, coalesce(a.started_at, a.starts_at) as "startsAt", a.ends_at as "endsAt",
  to_char(coalesce(a.service_date, (a.starts_at at time zone 'Asia/Kolkata')::date), 'YYYY-MM-DD') as date,
  a.duration_min as "durationMin", a.price_inr as price, a.customer_note as note,
  s.name as "salonName", s.slug as "salonSlug", s.status as "salonStatus", s.phone as "salonPhone",
  s.address, s.city, ST_Y(s.location::geometry) as lat, ST_X(s.location::geometry) as lng,
  split_part(coalesce(m.display_name, su.name), ' ', 1) as stylist,
  coalesce((select array_agg(sv.name order by sv.name) from appointment_services x
            join services sv on sv.id = x.service_id where x.appointment_id = a.id), '{}') as services,
  b.total as "billTotal", b.receipt_code as "receiptCode",
  (a.cancelled_by is not null and a.cancelled_by = a.created_by) as "cancelledByMe"`;

const myBookingJoins = sql`
  from appointments a
  join customers c on c.id = a.customer_id
  join salons s on s.id = a.salon_id
  left join users su on su.id = a.staff_id
  left join salon_members m on m.salon_id = a.salon_id and m.user_id = a.staff_id
  left join bills b on b.appointment_id = a.id and b.voided_at is null`;

export async function listMyBookings(user: SessionUser): Promise<MyBooking[]> {
  return sql<MyBooking[]>`
    select ${myBookingColumns} ${myBookingJoins}
    where (c.user_id = ${user.id} or c.phone = ${user.phone})
    order by coalesce(a.started_at, a.starts_at) desc limit 100`;
}

export async function getMyBooking(user: SessionUser, id: string): Promise<MyBooking | null> {
  if (!ID.test(id)) return null;
  const [b] = await sql<MyBooking[]>`
    select ${myBookingColumns} ${myBookingJoins}
    where a.id = ${id} and (c.user_id = ${user.id} or c.phone = ${user.phone})`;
  return b ?? null;
}

export const isUpcoming = (b: Pick<MyBooking, 'status' | 'endsAt'>) =>
  (b.status === 'BOOKED' || b.status === 'CONFIRMED') && b.endsAt.getTime() > Date.now();

export async function cancelMyBooking(
  user: SessionUser,
  id: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!ID.test(id)) return { ok: false, error: 'Booking not found.' };
  const [row] = await sql<
    {
      salonId: string;
      startsAt: Date;
      salonPhone: string | null;
      stylistPhone: string | null;
      name: string;
      date: string;
    }[]
  >`
    update appointments a set status = 'CANCELLED', cancelled_at = now(), cancelled_by = ${user.id}, updated_at = now()
    from customers c, salons s
    where a.id = ${id} and c.id = a.customer_id and s.id = a.salon_id
      and (c.user_id = ${user.id} or c.phone = ${user.phone})
      and a.status in ('BOOKED', 'CONFIRMED') and a.starts_at > now()
    returning a.salon_id as "salonId", a.starts_at as "startsAt", s.phone as "salonPhone", c.name,
              to_char(a.service_date, 'YYYY-MM-DD') as date,
              (select phone from users where id = a.staff_id) as "stylistPhone"`;
  if (!row) return { ok: false, error: 'This booking can’t be cancelled any more.' };
  await audit({
    actorId: user.id,
    action: 'booking.cancelled',
    targetType: 'appointment',
    targetId: id,
    salonId: row.salonId,
  });
  const time = new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  }).format(row.startsAt);
  const msg = `Booking cancelled by customer: ${row.name}, ${shortDay(row.date)} ${time}.`;
  await notify([
    [row.stylistPhone, msg],
    [row.salonPhone !== row.stylistPhone ? row.salonPhone : null, msg],
  ]);
  return { ok: true };
}
