import 'server-only';
import { z } from 'zod';
import { sql, takeTurns } from './db';
import { newWorkBlocked } from './entitlements';
import { randomToken } from './crypto';
import { normalizeIndianPhone } from './phone';
import { audit } from './audit';
import { estimateQueue, type QueueEntry, type QueueStylist } from '@/lib/queue';
import { awayNow } from './schedule';

const TODAY = sql`(now() at time zone 'Asia/Kolkata')::date`;

export interface QueueService {
  id: string;
  name: string;
  category: string;
  priceInr: number;
  durationMin: number;
}

export interface QueueBoard {
  now: string;
  salon: { name: string; upiId: string | null };
  stylists: QueueStylist[];
  waiting: QueueEntry[];
  /** Finished today but not paid yet. */
  toBill: QueueEntry[];
  finished: QueueEntry[];
  services: QueueService[];
  /** Money collected today (live bills only). */
  takings: { total: number; cash: number; upi: number; card: number; bills: number };
}

export type QueueResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

type Row = Omit<QueueEntry, 'checkedInAt' | 'startedAt' | 'finishedAt'> & {
  checkedInAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
};

const entryColumns = sql`
  a.id, a.token, a.status, coalesce(c.name, 'Walk-in') as "customerName", c.phone,
  a.duration_min as "durationMin", a.price_inr as "priceInr", a.staff_id as "staffId",
  coalesce(a.checked_in_at, a.created_at) as "checkedInAt", a.started_at as "startedAt",
  a.finished_at as "finishedAt", a.track_code as "trackCode",
  coalesce((select array_agg(s.name order by s.name) from appointment_services x
            join services s on s.id = x.service_id where x.appointment_id = a.id), '{}') as services,
  coalesce((select json_agg(json_build_object('serviceId', x.service_id, 'name', s.name, 'price', x.price) order by s.name)
            from appointment_services x join services s on s.id = x.service_id
            where x.appointment_id = a.id), '[]'::json) as lines,
  (select json_build_object('id', b.id, 'billNo', b.bill_no, 'total', b.total, 'discount', b.discount,
                            'mode', b.payment_mode, 'receiptCode', b.receipt_code)
     from bills b where b.appointment_id = a.id and b.voided_at is null) as bill`;

function toEntry(r: Row): QueueEntry {
  return {
    ...r,
    checkedInAt: r.checkedInAt.toISOString(),
    startedAt: r.startedAt?.toISOString() ?? null,
    finishedAt: r.finishedAt?.toISOString() ?? null,
  };
}

async function stylistsOf(salonId: string) {
  return sql<{ userId: string; name: string }[]>`
    select m.user_id as "userId", coalesce(m.display_name, u.name, 'Stylist') as name
    from salon_members m join users u on u.id = m.user_id
    where m.salon_id = ${salonId} and m.active and m.removed_at is null and m.serves_customers
    order by m.created_at`;
}

export async function getQueueBoard(salonId: string): Promise<QueueBoard> {
  const [stylists, rows, services, [salon], [takings], away] = await Promise.all([
    stylistsOf(salonId),
    sql<Row[]>`
      select ${entryColumns}
      from appointments a join customers c on c.id = a.customer_id
      where a.salon_id = ${salonId} and a.service_date = ${TODAY} and a.token is not null
      order by a.token`,
    sql<QueueService[]>`
      select id, name, category, price as "priceInr", duration_min as "durationMin"
      from services where salon_id = ${salonId} and active order by category, price`,
    sql<{ name: string; upiId: string | null }[]>`
      select name, upi_id as "upiId" from salons where id = ${salonId}`,
    sql<QueueBoard['takings'][]>`
      -- Money received today (split payments count per mode), on bills that are not void.
      select coalesce(sum(p.amount), 0)::int as total,
             coalesce(sum(p.amount) filter (where p.mode = 'CASH'), 0)::int as cash,
             coalesce(sum(p.amount) filter (where p.mode = 'UPI'), 0)::int as upi,
             coalesce(sum(p.amount) filter (where p.mode = 'CARD'), 0)::int as card,
             count(distinct p.bill_id)::int as bills
      from bill_payments p join bills b on b.id = p.bill_id
      where p.salon_id = ${salonId} and p.business_date = ${TODAY} and b.voided_at is null`,
    awayNow(salonId),
  ]);
  const entries = rows.map(toEntry);
  return {
    now: new Date().toISOString(),
    salon,
    takings,
    stylists: stylists.map((s) => ({
      ...s,
      serving: entries.find((e) => e.status === 'IN_SERVICE' && e.staffId === s.userId) ?? null,
      away: away.get(s.userId) ?? null,
    })),
    waiting: entries.filter((e) => e.status === 'WAITING'),
    toBill: entries.filter((e) => e.status === 'COMPLETED' && !e.bill),
    finished: entries
      .filter((e) => e.status !== 'WAITING' && e.status !== 'IN_SERVICE')
      .sort((a, b) => b.token - a.token),
    services,
  };
}

/* ---------------- add a walk-in ---------------- */

export const walkInInput = z.object({
  serviceIds: z.array(z.string().uuid()).min(1, 'Pick at least one service').max(10),
  name: z.string().trim().max(60).optional().default(''),
  phone: z.string().trim().max(20).optional().default(''),
  staffId: z.string().uuid().nullable().optional().default(null),
});

export async function addWalkIn(
  salonId: string,
  actorId: string,
  input: unknown
): Promise<QueueResult<{ id: string; token: number; trackCode: string; waitMin: number | null }>> {
  const parsed = walkInInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;
  const ended = await newWorkBlocked(salonId);
  if (ended) return ended;

  let phone: string | null = null;
  if (d.phone) {
    phone = normalizeIndianPhone(d.phone);
    if (!phone)
      return {
        ok: false,
        error: 'Mobile number looks wrong. Leave it empty if they don’t want to share it.',
      };
  }

  const services = await sql<{ id: string; price: number; duration_min: number }[]>`
    select id, price, duration_min from services
    where salon_id = ${salonId} and active and id = any(${d.serviceIds}::uuid[])`;
  if (services.length !== new Set(d.serviceIds).size)
    return { ok: false, error: 'Some services are no longer available. Refresh the page.' };

  if (d.staffId && !(await stylistsOf(salonId)).some((s) => s.userId === d.staffId)) {
    return { ok: false, error: 'That stylist isn’t taking customers.' };
  }
  if (d.staffId) {
    const off = (await awayNow(salonId)).get(d.staffId);
    if (off && !off.backAt)
      return {
        ok: false,
        error: `That stylist is off for the rest of today (${off.label.toLowerCase()}).`,
      };
  }

  const price = services.reduce((a, s) => a + s.price, 0);
  const duration = services.reduce((a, s) => a + s.duration_min, 0);
  const name = d.name || null;

  const result = await sql.begin(async (tx) => {
    await takeTurns(tx, `numbers:${salonId}`);
    // Customer identity is the phone number, per salon. No phone = a one-off walk-in record.
    let customerId: string;
    if (phone) {
      const [c] = await tx<{ id: string }[]>`
        insert into customers (salon_id, phone, name, user_id)
        values (${salonId}, ${phone}, ${name ?? 'Walk-in'}, (select id from users where phone = ${phone}))
        on conflict (salon_id, phone) where phone is not null
        do update set name = coalesce(${name}, customers.name), updated_at = now()
        returning id`;
      customerId = c.id;
    } else {
      const [c] = await tx<{ id: string }[]>`
        insert into customers (salon_id, name) values (${salonId}, ${name ?? 'Walk-in'}) returning id`;
      customerId = c.id;
    }

    const trackCode = randomToken(6);
    // Next token for today. The unique index makes a simultaneous add retry with the next number.
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const [a] = await tx.savepoint(
          (sp) => sp<{ id: string; token: number }[]>`
          insert into appointments (salon_id, customer_id, staff_id, starts_at, ends_at, status, source,
                                    service_date, token, duration_min, price_inr, checked_in_at, track_code, created_by)
          values (${salonId}, ${customerId}, ${d.staffId}, now(), now() + make_interval(mins => ${duration}::int),
                  'WAITING', 'WALK_IN', ${TODAY},
                  (select coalesce(max(token), 0) + 1 from appointments where salon_id = ${salonId} and service_date = ${TODAY}),
                  ${duration}::int, ${price}::int, now(), ${trackCode}, ${actorId})
          returning id, token`
        );
        for (const s of services) {
          await tx`insert into appointment_services (appointment_id, service_id, price) values (${a.id}, ${s.id}, ${s.price}::int)`;
        }
        return { ...a, trackCode };
      } catch (e) {
        if ((e as { constraint_name?: string }).constraint_name !== 'appointments_token_unique')
          throw e;
      }
    }
    throw new Error('Could not issue a token');
  });

  await audit({
    actorId,
    action: 'queue.walk_in',
    targetType: 'appointment',
    targetId: result.id,
    salonId,
    meta: { token: result.token, price },
  });

  const board = await getQueueBoard(salonId);
  const est = estimateQueue(board.stylists, board.waiting, Date.now()).estimates.get(result.id);
  return { ok: true, ...result, waitMin: est ? est.waitMin : null };
}

/* ---------------- move people through the queue ---------------- */

async function isStylist(salonId: string, userId: string) {
  return (await stylistsOf(salonId)).some((s) => s.userId === userId);
}

const busyError = (e: unknown) =>
  (e as { constraint_name?: string }).constraint_name === 'appointments_one_in_service';

/** Starts a specific waiting customer with a chosen stylist. */
export async function startService(
  salonId: string,
  actorId: string,
  entryId: string,
  stylistId: string
): Promise<QueueResult> {
  if (!(await isStylist(salonId, stylistId)))
    return { ok: false, error: 'That stylist isn’t taking customers.' };
  try {
    const rows = await sql`
      update appointments set status = 'IN_SERVICE', staff_id = ${stylistId}, started_at = now(),
        starts_at = now(), ends_at = now() + make_interval(mins => duration_min), updated_at = now()
      where id = ${entryId} and salon_id = ${salonId} and status = 'WAITING' and service_date = ${TODAY}
      returning id`;
    if (!rows.length) return { ok: false, error: 'This customer is no longer waiting.' };
  } catch (e) {
    if (busyError(e))
      return {
        ok: false,
        error: 'That stylist is still with another customer. Finish that one first.',
      };
    throw e;
  }
  await audit({
    actorId,
    action: 'queue.started',
    targetType: 'appointment',
    targetId: entryId,
    salonId,
    meta: { stylistId },
  });
  return { ok: true };
}

/** The stylist takes the next customer who either asked for them or for anyone. */
export async function callNext(
  salonId: string,
  actorId: string,
  stylistId: string
): Promise<QueueResult<{ token: number }>> {
  if (!(await isStylist(salonId, stylistId)))
    return { ok: false, error: 'That stylist isn’t taking customers.' };
  try {
    const [row] = await sql<{ id: string; token: number }[]>`
      update appointments set status = 'IN_SERVICE', staff_id = ${stylistId}, started_at = now(),
        starts_at = now(), ends_at = now() + make_interval(mins => duration_min), updated_at = now()
      where id = (
        select id from appointments
        where salon_id = ${salonId} and service_date = ${TODAY} and status = 'WAITING'
          and (staff_id is null or staff_id = ${stylistId})
        order by token limit 1 for update skip locked)
      returning id, token`;
    if (!row) return { ok: false, error: 'Nobody is waiting for you right now.' };
    await audit({
      actorId,
      action: 'queue.started',
      targetType: 'appointment',
      targetId: row.id,
      salonId,
      meta: { stylistId },
    });
    return { ok: true, token: row.token };
  } catch (e) {
    if (busyError(e)) return { ok: false, error: 'Finish your current customer first.' };
    throw e;
  }
}

/** `onlyStylist` limits a stylist to finishing their own customer. */
export async function finishService(
  salonId: string,
  actorId: string,
  entryId: string,
  onlyStylist?: string
): Promise<QueueResult> {
  const [row] = await sql<{ customer_id: string }[]>`
    update appointments set status = 'COMPLETED', finished_at = now(), ends_at = now(), updated_at = now()
    where id = ${entryId} and salon_id = ${salonId} and status = 'IN_SERVICE'
      and (${onlyStylist ?? null}::uuid is null or staff_id = ${onlyStylist ?? null}::uuid)
    returning customer_id`;
  if (!row) return { ok: false, error: 'This customer is not in service.' };
  await sql`update customers set last_visit_at = now(), updated_at = now() where id = ${row.customer_id}`;
  await audit({
    actorId,
    action: 'queue.completed',
    targetType: 'appointment',
    targetId: entryId,
    salonId,
  });
  return { ok: true };
}

export async function closeEntry(
  salonId: string,
  actorId: string,
  entryId: string,
  outcome: 'CANCELLED' | 'NO_SHOW'
): Promise<QueueResult> {
  const rows = await sql`
    update appointments set status = ${outcome}, finished_at = now(), updated_at = now()
    where id = ${entryId} and salon_id = ${salonId}
      and (status = 'WAITING' or (status = 'IN_SERVICE' and ${outcome} = 'CANCELLED'))
    returning id`;
  if (!rows.length) return { ok: false, error: 'This customer is no longer in the queue.' };
  await audit({
    actorId,
    action: outcome === 'NO_SHOW' ? 'queue.no_show' : 'queue.cancelled',
    targetType: 'appointment',
    targetId: entryId,
    salonId,
  });
  return { ok: true };
}

/** Undo a mistaken Done / Cancel / No-show while it's still today. */
export async function reopenEntry(
  salonId: string,
  actorId: string,
  entryId: string
): Promise<QueueResult> {
  const rows = await sql`
    update appointments set status = 'WAITING', started_at = null, finished_at = null, updated_at = now()
    where id = ${entryId} and salon_id = ${salonId} and service_date = ${TODAY}
      and status in ('COMPLETED', 'CANCELLED', 'NO_SHOW')
      and not exists (select 1 from bills b where b.appointment_id = appointments.id and b.voided_at is null)
    returning id`;
  if (!rows.length)
    return {
      ok: false,
      error: 'This can’t be reopened. If it was paid, the owner must void the bill first.',
    };
  await audit({
    actorId,
    action: 'queue.reopened',
    targetType: 'appointment',
    targetId: entryId,
    salonId,
  });
  return { ok: true };
}

export async function setServesCustomers(salonId: string, userId: string, on: boolean) {
  await sql`update salon_members set serves_customers = ${on}, updated_at = now()
            where salon_id = ${salonId} and user_id = ${userId}`;
}

/* ---------------- public token page ---------------- */

export interface Tracking {
  salonName: string;
  salonAddress: string;
  token: number;
  status: QueueEntry['status'];
  ahead: number;
  waitMin: number | null;
  stylistName: string | null;
  services: string[];
  isToday: boolean;
}

export async function getTracking(code: string): Promise<Tracking | null> {
  if (!/^[\w-]{6,16}$/.test(code)) return null;
  const [row] = await sql<
    { id: string; salon_id: string; salon_name: string; address: string; is_today: boolean }[]
  >`
    select a.id, a.salon_id, s.name as salon_name, s.address, (a.service_date = ${TODAY}) as is_today
    from appointments a join salons s on s.id = a.salon_id where a.track_code = ${code}`;
  if (!row) return null;

  const board = await getQueueBoard(row.salon_id);
  const all = [
    ...board.waiting,
    ...board.stylists.flatMap((s) => (s.serving ? [s.serving] : [])),
    ...board.finished,
  ];
  const me = all.find((e) => e.id === row.id);
  if (!me) {
    return {
      salonName: row.salon_name,
      salonAddress: row.address,
      token: 0,
      status: 'COMPLETED',
      ahead: 0,
      waitMin: null,
      stylistName: null,
      services: [],
      isToday: false,
    };
  }
  const { estimates } = estimateQueue(board.stylists, board.waiting, Date.now());
  const est = estimates.get(me.id);
  const stylistId = me.status === 'WAITING' ? est?.stylistId : me.staffId;
  const stylist = board.stylists.find((s) => s.userId === stylistId);
  return {
    salonName: row.salon_name,
    salonAddress: row.address,
    token: me.token,
    status: me.status,
    ahead: board.waiting.filter((w) => w.token < me.token).length,
    waitMin: me.status === 'WAITING' ? (est?.waitMin ?? null) : null,
    stylistName: stylist ? stylist.name.split(' ')[0] : null,
    services: me.services,
    isToday: row.is_today,
  };
}
