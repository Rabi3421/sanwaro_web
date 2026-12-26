import 'server-only';
import { z } from 'zod';
import { sql, takeTurns } from './db';
import { newWorkBlocked } from './entitlements';
import { audit } from './audit';
import { randomToken } from './crypto';
import { appUrl, sendSms } from './notify';
import { onBookingConfirmed } from './wa';
import { normalizeIndianPhone } from './phone';
import { bookableStylists, busyOn, chosenServices, salonForBooking } from './booking';
import {
  LEAD_MIN,
  addDays,
  buildSlots,
  istInstant,
  istToday,
  minutesLabel,
  shortDay,
  type Slot,
} from '@/lib/slots';

/**
 * The owner's side of bookings: book for a client who phoned or messaged, move a booking,
 * check a client in when they arrive (they join the queue), cancel, or mark a no-show.
 */

/** The owner can book this far ahead. */
export const OWNER_DAYS_AHEAD = 90;
const TODAY = sql`(now() at time zone 'Asia/Kolkata')::date`;

export type ApptResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

// ---- free times ------------------------------------------------------------------------

export interface OwnerSlots {
  slots: Slot[];
  closed: boolean;
  durationMin: number;
  price: number;
}

/**
 * Start times on a day where the stylist (or anyone) is free for the chosen services. Unlike
 * online booking there is no 30-minute lead and the owner can look 90 days ahead.
 */
export async function ownerSlots(
  salonId: string,
  date: string,
  serviceIds: string[],
  staffId: string | null,
  exceptId: string | null = null
): Promise<ApptResult<OwnerSlots>> {
  const today = istToday();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today || date > addDays(today, OWNER_DAYS_AHEAD))
    return { ok: false, error: `Pick a day from today to ${OWNER_DAYS_AHEAD} days ahead.` };
  const salon = await salonForBooking(salonId);
  if (!salon) return { ok: false, error: 'Your salon is not active.' };
  const services = await chosenServices(salonId, serviceIds);
  if (!services) return { ok: false, error: 'Pick at least one service from your menu.' };
  const stylists = await bookableStylists(salonId);
  const ids = staffId
    ? stylists.filter((s) => s.id === staffId).map((s) => s.id)
    : stylists.map((s) => s.id);
  if (staffId && !ids.length) return { ok: false, error: 'That stylist isn’t taking customers.' };
  if (!ids.length) return { ok: false, error: 'No stylist is taking customers. Check Team.' };
  const durationMin = services.reduce((a, s) => a + s.durationMin, 0);
  const slots = buildSlots({
    date,
    opensAt: salon.opensAt,
    closesAt: salon.closesAt,
    weeklyOff: salon.weeklyOff,
    durationMin,
    stylistIds: ids,
    busy: await busyOn(salonId, date, exceptId),
    // buildSlots keeps a lead time for online bookings; the desk can book from right now.
    now: Date.now() - LEAD_MIN * 60_000,
  });
  return {
    ok: true,
    slots,
    closed: salon.weeklyOff.includes(new Date(`${date}T00:00:00Z`).getUTCDay()),
    durationMin,
    price: services.reduce((a, s) => a + s.price, 0),
  };
}

/** "Any stylist": whoever is free with the fewest bookings that day, so work is shared. */
async function pickOrder(salonId: string, date: string, slot: Slot, staffId: string | null) {
  if (staffId) return [staffId];
  const busy = await busyOn(salonId, date);
  const load = (id: string) => busy.filter((b) => b.staffId === id && !b.off).length;
  return [...slot.free].sort((a, b) => load(a) - load(b));
}

const overlap = (e: unknown) => (e as { code?: string }).code === '23P01';

async function stylistName(salonId: string, staffId: string) {
  const [s] = await sql<{ name: string; phone: string | null }[]>`
    select split_part(coalesce(m.display_name, u.name, 'Stylist'), ' ', 1) as name, u.phone
    from salon_members m join users u on u.id = m.user_id
    where m.salon_id = ${salonId} and m.user_id = ${staffId}`;
  return s ?? { name: 'a stylist', phone: null };
}

async function sms(to: string | null | undefined, body: string) {
  if (!to) return;
  try {
    await sendSms(to, body);
  } catch (e) {
    console.error('booking sms failed', e);
  }
}

// ---- book ------------------------------------------------------------------------------

const bookInput = z.object({
  customer: z.discriminatedUnion('type', [
    z.object({ type: z.literal('EXISTING'), id: z.string().uuid() }),
    z.object({
      type: z.literal('NEW'),
      name: z.string().trim().min(2, 'Enter the client’s name').max(60),
      phone: z.string().trim().max(20),
    }),
  ]),
  serviceIds: z.array(z.string().uuid()).min(1, 'Pick at least one service').max(10),
  staffId: z.string().uuid().nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a day'),
  minutes: z
    .number({ message: 'Pick a time' })
    .int()
    .min(0)
    .max(24 * 60),
  note: z.string().trim().max(200, 'Keep the note under 200 characters').default(''),
  /** Send the client an SMS with the time. */
  notify: z.boolean().default(true),
});

/** Booked by the desk for a client who phoned or messaged. Source PHONE. */
export async function ownerBook(
  salonId: string,
  actorId: string,
  input: unknown
): Promise<ApptResult<{ id: string }>> {
  const parsed = bookInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;
  const ended = await newWorkBlocked(salonId);
  if (ended) return ended;

  let phone: string | null = null;
  if (d.customer.type === 'NEW') {
    phone = normalizeIndianPhone(d.customer.phone);
    if (!phone) return { ok: false, error: 'Enter the client’s 10-digit mobile number.' };
  } else {
    const [c] = await sql<{ phone: string | null }[]>`
      select phone from customers where id = ${d.customer.id} and salon_id = ${salonId}`;
    if (!c) return { ok: false, error: 'That client was not found.' };
    phone = c.phone;
  }

  const res = await ownerSlots(salonId, d.date, d.serviceIds, d.staffId);
  if (!res.ok) return res;
  const slot = res.slots.find((s) => s.minutes === d.minutes);
  if (!slot) return { ok: false, error: 'That time is no longer free. Pick another time.' };
  const services = (await chosenServices(salonId, d.serviceIds))!;
  const startsAt = new Date(istInstant(d.date, d.minutes));
  const endsAt = new Date(startsAt.getTime() + res.durationMin * 60_000);

  let id: string | null = null;
  let staffId: string | null = null;
  let customerName = '';
  for (const candidate of await pickOrder(salonId, d.date, slot, d.staffId)) {
    try {
      const r = await sql.begin(async (tx) => {
        await takeTurns(tx, `chair:${candidate}`);
        let c: { id: string; name: string };
        if (d.customer.type === 'EXISTING') {
          [c] = await tx<{ id: string; name: string }[]>`
            select id, name from customers where id = ${d.customer.id} and salon_id = ${salonId}`;
        } else {
          [c] = await tx<{ id: string; name: string }[]>`
            insert into customers (salon_id, phone, name, user_id)
            values (${salonId}, ${phone}, ${d.customer.name}, (select id from users where phone = ${phone}))
            on conflict (salon_id, phone) where phone is not null
            do update set updated_at = now(),
              name = case when customers.name in ('Walk-in', 'Client', '') then excluded.name else customers.name end
            returning id, name`;
        }
        const [a] = await tx<{ id: string }[]>`
          insert into appointments (salon_id, customer_id, staff_id, starts_at, ends_at, status, source,
                                    service_date, duration_min, price_inr, customer_note, track_code, created_by)
          values (${salonId}, ${c.id}, ${candidate}, ${startsAt}, ${endsAt}, 'CONFIRMED', 'PHONE',
                  ${d.date}::date, ${res.durationMin}::int, ${res.price}::int, ${d.note || null},
                  ${randomToken(6)}, ${actorId})
          returning id`;
        for (const s of services)
          await tx`insert into appointment_services (appointment_id, service_id, price)
                   values (${a.id}, ${s.id}, ${s.price}::int)`;
        return { id: a.id, name: c.name };
      });
      id = r.id;
      customerName = r.name;
      staffId = candidate;
      break;
    } catch (e) {
      if (!overlap(e)) throw e;
    }
  }
  if (!id || !staffId) return { ok: false, error: 'Someone just took that time. Pick another.' };

  await audit({
    actorId,
    action: 'booking.created_by_salon',
    targetType: 'appointment',
    targetId: id,
    salonId,
    meta: { date: d.date, time: minutesLabel(d.minutes), staffId, price: res.price },
  });
  const salon = (await salonForBooking(salonId))!;
  const stylist = await stylistName(salonId, staffId);
  const when = `${shortDay(d.date)}, ${minutesLabel(d.minutes)}`;
  const what = services.map((s) => s.name).join(', ');
  if (d.notify)
    await sms(
      phone,
      `${salon.name}: you're booked for ${when} with ${stylist.name}. ${what}, ₹${res.price}. To change it, call ${salon.phone ?? 'the salon'}.`
    );
  await sms(stylist.phone, `New booking ${when}: ${customerName}, ${what}.`);
  if (d.notify) await onBookingConfirmed(id);
  return { ok: true, id };
}

// ---- change a booking ------------------------------------------------------------------

type Booking = {
  id: string;
  status: string;
  day: string;
  starts_at: Date;
  staff_id: string | null;
  phone: string | null;
  name: string;
  minutes: number;
};

async function loadBooking(salonId: string, id: string): Promise<Booking | null> {
  const [b] = await sql<Booking[]>`
    select a.id, a.status, to_char(coalesce(a.service_date, (a.starts_at at time zone 'Asia/Kolkata')::date), 'YYYY-MM-DD') as day, a.starts_at, a.staff_id,
           c.phone, c.name,
           (extract(hour from a.starts_at at time zone 'Asia/Kolkata') * 60
            + extract(minute from a.starts_at at time zone 'Asia/Kolkata'))::int as minutes
    from appointments a join customers c on c.id = a.customer_id
    where a.id = ${id} and a.salon_id = ${salonId}`;
  return b ?? null;
}

const OPEN = ['BOOKED', 'CONFIRMED'];

const moveInput = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a day'),
  minutes: z
    .number({ message: 'Pick a time' })
    .int()
    .min(0)
    .max(24 * 60),
  staffId: z.string().uuid().nullable(),
  notify: z.boolean().default(true),
});

/** A new day, time or stylist for an upcoming booking. Its services stay the same. */
export async function moveBooking(
  salonId: string,
  actorId: string,
  id: string,
  input: unknown
): Promise<ApptResult> {
  const parsed = moveInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;
  const b = await loadBooking(salonId, id);
  if (!b) return { ok: false, error: 'This booking was not found.' };
  if (!OPEN.includes(b.status))
    return { ok: false, error: 'Only an upcoming booking can be moved.' };
  const serviceIds = (
    await sql<
      { service_id: string }[]
    >`select service_id from appointment_services where appointment_id = ${id}`
  ).map((r) => r.service_id);

  const res = await ownerSlots(salonId, d.date, serviceIds, d.staffId, id);
  if (!res.ok) return res;
  const slot = res.slots.find((s) => s.minutes === d.minutes);
  if (!slot) return { ok: false, error: 'That time isn’t free. Pick another time.' };
  const startsAt = new Date(istInstant(d.date, d.minutes));
  const endsAt = new Date(startsAt.getTime() + res.durationMin * 60_000);

  let staffId: string | null = null;
  // Keep the same stylist if they're free and none was asked for.
  const order = d.staffId
    ? [d.staffId]
    : b.staff_id && slot.free.includes(b.staff_id)
      ? [b.staff_id]
      : await pickOrder(salonId, d.date, slot, null);
  for (const candidate of order) {
    try {
      const rows = await sql.begin(async (tx) => {
        await takeTurns(tx, `chair:${candidate}`);
        return tx`
          update appointments set starts_at = ${startsAt}, ends_at = ${endsAt}, service_date = ${d.date}::date,
            staff_id = ${candidate}, duration_min = ${res.durationMin}::int, updated_at = now()
          where id = ${id} and salon_id = ${salonId} and status in ('BOOKED', 'CONFIRMED')
          returning id`;
      });
      if (!rows.length) return { ok: false, error: 'Only an upcoming booking can be moved.' };
      staffId = candidate;
      break;
    } catch (e) {
      if (!overlap(e)) throw e;
    }
  }
  if (!staffId) return { ok: false, error: 'Someone just took that time. Pick another.' };

  await audit({
    actorId,
    action: 'booking.moved',
    targetType: 'appointment',
    targetId: id,
    salonId,
    meta: {
      from: `${b.day} ${minutesLabel(b.minutes)}`,
      to: `${d.date} ${minutesLabel(d.minutes)}`,
      staffId,
    },
  });
  const salon = (await salonForBooking(salonId))!;
  const stylist = await stylistName(salonId, staffId);
  const when = `${shortDay(d.date)}, ${minutesLabel(d.minutes)}`;
  if (d.notify)
    await sms(b.phone, `${salon.name}: your booking is now ${when} with ${stylist.name}.`);
  if (staffId !== b.staff_id || d.date !== b.day || d.minutes !== b.minutes)
    await sms(stylist.phone, `Booking moved to ${when}: ${b.name}.`);
  return { ok: true };
}

/**
 * The client has arrived: the booking joins today's queue with a token, keeping the stylist
 * they booked. From there the desk starts, finishes and bills it like any walk-in.
 */
export async function checkInBooking(
  salonId: string,
  actorId: string,
  id: string
): Promise<ApptResult<{ token: number }>> {
  const b = await loadBooking(salonId, id);
  if (!b) return { ok: false, error: 'This booking was not found.' };
  if (!OPEN.includes(b.status))
    return { ok: false, error: 'This booking is not waiting to arrive.' };
  if (b.day !== istToday()) return { ok: false, error: 'Only today’s bookings can be checked in.' };

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const [row] = await sql.begin(async (tx) => {
        await takeTurns(tx, `numbers:${salonId}`);
        return tx<{ token: number }[]>`
          update appointments set status = 'WAITING', checked_in_at = now(),
            track_code = coalesce(track_code, ${randomToken(6)}), updated_at = now(),
            token = (select coalesce(max(token), 0) + 1 from appointments
                     where salon_id = ${salonId} and service_date = ${TODAY})
          where id = ${id} and salon_id = ${salonId} and status in ('BOOKED', 'CONFIRMED')
          returning token`;
      });
      if (!row) return { ok: false, error: 'This booking is not waiting to arrive.' };
      await audit({
        actorId,
        action: 'booking.checked_in',
        targetType: 'appointment',
        targetId: id,
        salonId,
        meta: { token: row.token },
      });
      return { ok: true, token: row.token };
    } catch (e) {
      if ((e as { constraint_name?: string }).constraint_name !== 'appointments_token_unique')
        throw e;
    }
  }
  return { ok: false, error: 'Could not give a token. Try again.' };
}

/** Cancelled by the salon (the client asked, or the salon can't make it). */
export async function cancelBooking(
  salonId: string,
  actorId: string,
  id: string,
  notify: boolean
): Promise<ApptResult> {
  const b = await loadBooking(salonId, id);
  if (!b) return { ok: false, error: 'This booking was not found.' };
  const rows = await sql`
    update appointments set status = 'CANCELLED', cancelled_at = now(), cancelled_by = ${actorId},
      updated_at = now()
    where id = ${id} and salon_id = ${salonId} and status in ('BOOKED', 'CONFIRMED')
    returning id`;
  if (!rows.length) return { ok: false, error: 'Only an upcoming booking can be cancelled.' };
  await audit({
    actorId,
    action: 'booking.cancelled_by_salon',
    targetType: 'appointment',
    targetId: id,
    salonId,
  });
  if (notify) {
    // salonForBooking is null once the plan has ended. The client is still told, but without a
    // link to a page that can't take their booking.
    const [[salon], open] = await Promise.all([
      sql<{ name: string }[]>`select name from salons where id = ${salonId}`,
      salonForBooking(salonId),
    ]);
    const again = open ? ` Book again: ${appUrl(`/s/${open.slug}`)}` : '';
    await sms(
      b.phone,
      `${salon.name}: your booking for ${shortDay(b.day)}, ${minutesLabel(b.minutes)} is cancelled.${again}`
    );
  }
  return { ok: true };
}

/** The client didn't come. Only once the booked time has started. */
export async function markNoShow(
  salonId: string,
  actorId: string,
  id: string
): Promise<ApptResult> {
  const b = await loadBooking(salonId, id);
  if (!b) return { ok: false, error: 'This booking was not found.' };
  if (b.starts_at.getTime() > Date.now())
    return { ok: false, error: 'You can mark a no-show once the booked time has started.' };
  const rows = await sql`
    update appointments set status = 'NO_SHOW', finished_at = now(), updated_at = now()
    where id = ${id} and salon_id = ${salonId} and status in ('BOOKED', 'CONFIRMED')
    returning id`;
  if (!rows.length) return { ok: false, error: 'This booking is not waiting to arrive.' };
  await audit({
    actorId,
    action: 'booking.no_show',
    targetType: 'appointment',
    targetId: id,
    salonId,
  });
  return { ok: true };
}

// ---- data for the booking form ---------------------------------------------------------

export interface BookMenu {
  services: { id: string; name: string; category: string; price: number; durationMin: number }[];
  stylists: { id: string; name: string }[];
}

export async function bookingMenu(salonId: string): Promise<BookMenu> {
  const [services, stylists] = await Promise.all([
    sql<BookMenu['services']>`
      select s.id, s.name, s.price, s.duration_min as "durationMin",
             coalesce(top.name, s.category) as category
      from services s
      left join service_categories c on c.id = s.category_id
      left join service_categories top on top.id = coalesce(c.parent_id, c.id)
      where s.salon_id = ${salonId} and s.active
      order by top.position nulls last, top.name, s.position, s.price, s.name`,
    bookableStylists(salonId),
  ]);
  return { services, stylists };
}
