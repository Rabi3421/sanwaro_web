import 'server-only';
import { z } from 'zod';
import { sql } from './db';
import { audit } from './audit';
import { appUrl, sendEmail } from './notify';
import { renderEmail } from './emails';
import { istInstant, istToday, addDays, weekday, toMinutes } from '@/lib/slots';
import { kindLabel, rangeLabel, type DayHours, type TimeOffStatus } from '@/lib/schedule';

/**
 * Team members' working hours and time off, and what they mean for booking: an "off block"
 * is a stretch of a day when someone can't be booked or take walk-ins.
 */

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

// ---- off blocks -------------------------------------------------------------------------------

export interface OffBlock {
  staffId: string;
  date: string;
  /** Minutes after midnight, India time. */
  from: number;
  to: number;
  label: string;
}

/** Who is off when, on each of `dates` (YYYY-MM-DD, India time). */
export async function offBlocks(salonId: string, dates: string[]): Promise<OffBlock[]> {
  if (!dates.length) return [];
  const sorted = [...dates].sort();
  const first = istInstant(sorted[0], 0);
  const last = istInstant(sorted[sorted.length - 1], 24 * 60);
  const [custom, hours, leave] = await Promise.all([
    sql<{ user_id: string }[]>`
      select user_id from salon_members
      where salon_id = ${salonId} and active and removed_at is null and custom_hours`,
    sql<{ user_id: string; weekday: number; s: string; e: string }[]>`
      select user_id, weekday, to_char(starts_at, 'HH24:MI') as s, to_char(ends_at, 'HH24:MI') as e
      from staff_hours where salon_id = ${salonId}`,
    sql<{ user_id: string; starts_at: Date; ends_at: Date; kind: string }[]>`
      select user_id, starts_at, ends_at, kind from staff_time_off
      where salon_id = ${salonId} and status = 'APPROVED'
        and starts_at < ${new Date(last)} and ends_at > ${new Date(first)}`,
  ]);
  const out: OffBlock[] = [];
  for (const date of sorted) {
    const wd = weekday(date);
    for (const { user_id } of custom) {
      const h = hours.find((r) => r.user_id === user_id && r.weekday === wd);
      if (!h) {
        out.push({ staffId: user_id, date, from: 0, to: 1440, label: 'Day off' });
        continue;
      }
      const s = toMinutes(h.s);
      const e = toMinutes(h.e);
      if (s > 0) out.push({ staffId: user_id, date, from: 0, to: s, label: 'Not working' });
      if (e < 1440) out.push({ staffId: user_id, date, from: e, to: 1440, label: 'Not working' });
    }
    const dayStart = istInstant(date, 0);
    const dayEnd = istInstant(date, 1440);
    for (const t of leave) {
      const from = Math.max(t.starts_at.getTime(), dayStart);
      const to = Math.min(t.ends_at.getTime(), dayEnd);
      if (from < to)
        out.push({
          staffId: t.user_id,
          date,
          from: Math.round((from - dayStart) / 60_000),
          to: Math.round((to - dayStart) / 60_000),
          label: `${kindLabel(t.kind)}`,
        });
    }
  }
  return out;
}

/** Who is away right now, and when (today) they're back; null = not back today. */
export async function awayNow(salonId: string, now = Date.now()) {
  const today = istToday(now);
  const nowMin = Math.floor((now - istInstant(today, 0)) / 60_000);
  const blocks = await offBlocks(salonId, [today]);
  const away = new Map<string, { label: string; backAt: string | null }>();
  for (const staffId of new Set(blocks.map((b) => b.staffId))) {
    const mine = blocks.filter((b) => b.staffId === staffId).sort((a, b) => a.from - b.from);
    const hit = mine.find((b) => b.from <= nowMin && b.to > nowMin);
    if (!hit) continue;
    // Back-to-back blocks (leave until 2, then not working from 2) count as one.
    let to = hit.to;
    for (const b of mine) if (b.from <= to && b.to > to) to = b.to;
    away.set(staffId, {
      label: hit.label,
      backAt: to < 1440 ? new Date(istInstant(today, to)).toISOString() : null,
    });
  }
  return away;
}

// ---- working hours ----------------------------------------------------------------------------

export interface MemberHours {
  userId: string;
  name: string;
  jobTitle: string | null;
  servesCustomers: boolean;
  customHours: boolean;
  days: DayHours[];
}

export async function teamHours(salonId: string, userId?: string): Promise<MemberHours[]> {
  const members = await sql<Omit<MemberHours, 'days'>[]>`
    select m.user_id as "userId", coalesce(m.display_name, u.name, 'Staff') as name,
           m.job_title as "jobTitle", m.serves_customers as "servesCustomers",
           m.custom_hours as "customHours"
    from salon_members m join users u on u.id = m.user_id
    where m.salon_id = ${salonId} and m.active and m.removed_at is null
      ${userId ? sql`and m.user_id = ${userId}` : sql``}
    order by (m.role = 'OWNER'), m.created_at`;
  const rows = await sql<{ user_id: string; weekday: number; start: string; end: string }[]>`
    select user_id, weekday, to_char(starts_at, 'HH24:MI') as start, to_char(ends_at, 'HH24:MI') as end
    from staff_hours where salon_id = ${salonId}`;
  return members.map((m) => ({
    ...m,
    days: rows
      .filter((r) => r.user_id === m.userId)
      .map((r) => ({ weekday: r.weekday, start: r.start, end: r.end })),
  }));
}

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Pick a time');
const hoursInput = z.object({
  custom: z.boolean(),
  days: z
    .array(z.object({ weekday: z.number().int().min(0).max(6), start: hhmm, end: hhmm }))
    .max(7),
});

export async function saveHours(
  salonId: string,
  actorId: string,
  userId: string,
  input: unknown
): Promise<Result> {
  const parsed = hoursInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (new Set(d.days.map((x) => x.weekday)).size !== d.days.length)
    return { ok: false, error: 'Each day once, please.' };
  for (const x of d.days)
    if (toMinutes(x.end) <= toMinutes(x.start))
      return { ok: false, error: 'Each working day must end after it starts.' };
  if (d.custom && !d.days.length)
    return { ok: false, error: 'Pick at least one working day, or use the salon’s hours.' };
  const done = await sql.begin(async (tx) => {
    const rows = await tx`
      update salon_members set custom_hours = ${d.custom}, updated_at = now()
      where salon_id = ${salonId} and user_id = ${userId} and removed_at is null returning user_id`;
    if (!rows.length) return false;
    await tx`delete from staff_hours where salon_id = ${salonId} and user_id = ${userId}`;
    if (d.custom)
      for (const x of d.days)
        await tx`insert into staff_hours (salon_id, user_id, weekday, starts_at, ends_at)
                 values (${salonId}, ${userId}, ${x.weekday}, ${x.start}::time, ${x.end}::time)`;
    return true;
  });
  if (!done) return { ok: false, error: 'This team member was not found.' };
  await audit({
    actorId,
    action: 'staff.hours',
    targetType: 'user',
    targetId: userId,
    salonId,
    meta: d,
  });
  return { ok: true };
}

// ---- time off ---------------------------------------------------------------------------------

export interface TimeOffRow {
  id: string;
  userId: string;
  name: string;
  startsAt: Date;
  endsAt: Date;
  allDay: boolean;
  kind: string;
  note: string | null;
  status: TimeOffStatus;
  decisionNote: string | null;
  decidedBy: string | null;
  createdAt: Date;
}

const rowCols = sql`
  t.id, t.user_id as "userId", coalesce(m.display_name, u.name, 'Staff') as name,
  t.starts_at as "startsAt", t.ends_at as "endsAt", t.all_day as "allDay", t.kind, t.note,
  t.status, t.decision_note as "decisionNote", split_part(d.name, ' ', 1) as "decidedBy",
  t.created_at as "createdAt"`;
const rowFrom = sql`
  from staff_time_off t
  join salon_members m on m.salon_id = t.salon_id and m.user_id = t.user_id
  join users u on u.id = t.user_id
  left join users d on d.id = t.decided_by`;

/** Waiting requests, then time off that hasn't ended; the past 60 days with `history`. */
export async function listTimeOff(
  salonId: string,
  opts: { userId?: string; history?: boolean } = {}
): Promise<TimeOffRow[]> {
  return sql<TimeOffRow[]>`
    select ${rowCols} ${rowFrom}
    where t.salon_id = ${salonId}
      ${opts.userId ? sql`and t.user_id = ${opts.userId}` : sql``}
      and ${
        opts.history
          ? sql`t.ends_at > now() - interval '60 days'`
          : sql`(t.status = 'PENDING' or (t.status = 'APPROVED' and t.ends_at > now()))`
      }
    order by (t.status = 'PENDING') desc, t.starts_at
    limit 200`;
}

export interface Clash {
  id: string;
  startsAt: Date;
  client: string;
  services: string;
}

/** Bookings that fall in someone's time off: the owner moves or cancels them. */
export async function clashes(
  salonId: string,
  userId: string,
  startsAt: Date,
  endsAt: Date
): Promise<Clash[]> {
  return sql<Clash[]>`
    select a.id, a.starts_at as "startsAt", c.name as client,
      coalesce((select string_agg(sv.name, ', ') from appointment_services x
                join services sv on sv.id = x.service_id where x.appointment_id = a.id), '') as services
    from appointments a join customers c on c.id = a.customer_id
    where a.salon_id = ${salonId} and a.staff_id = ${userId}
      and a.status in ('BOOKED', 'CONFIRMED') and a.starts_at < ${endsAt} and a.ends_at > ${startsAt}
    order by a.starts_at limit 50`;
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date');
const timeOffInput = z.object({
  from: isoDate,
  to: isoDate,
  allDay: z.boolean(),
  startTime: hhmm.optional(),
  endTime: hhmm.optional(),
  kind: z.enum(['LEAVE', 'SICK', 'PERSONAL', 'OTHER']),
  note: z.string().trim().max(300, 'Keep the note under 300 letters').optional().default(''),
});

function toRange(
  input: unknown,
  earliest: string
):
  | { ok: false; error: string }
  | { ok: true; d: z.infer<typeof timeOffInput>; startsAt: Date; endsAt: Date } {
  const parsed = timeOffInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (d.from < earliest) return { ok: false, error: 'Pick a date from today on.' };
  if (d.to < d.from) return { ok: false, error: 'The last day must be on or after the first.' };
  if (d.to > addDays(istToday(), 365)) return { ok: false, error: 'Pick dates within a year.' };
  let s: number, e: number;
  if (d.allDay) {
    s = istInstant(d.from, 0);
    e = istInstant(d.to, 1440);
  } else {
    if (d.from !== d.to) return { ok: false, error: 'Part of a day is for one day only.' };
    if (!d.startTime || !d.endTime) return { ok: false, error: 'Pick the times.' };
    if (toMinutes(d.endTime) <= toMinutes(d.startTime))
      return { ok: false, error: 'The end time must be after the start.' };
    s = istInstant(d.from, toMinutes(d.startTime));
    e = istInstant(d.from, toMinutes(d.endTime));
  }
  if (e - s > 90 * 864e5) return { ok: false, error: 'Up to 90 days at a time.' };
  return { ok: true, d, startsAt: new Date(s), endsAt: new Date(e) };
}

async function overlapsOwn(salonId: string, userId: string, s: Date, e: Date) {
  const [x] = await sql`
    select 1 from staff_time_off where salon_id = ${salonId} and user_id = ${userId}
      and status in ('PENDING', 'APPROVED') and starts_at < ${e} and ends_at > ${s}`;
  return !!x;
}

async function people(salonId: string, userId: string) {
  const [r] = await sql<
    { salon: string; name: string; staff_email: string | null; owner_email: string | null }[]
  >`
    select s.name as salon, coalesce(m.display_name, u.name, 'Staff') as name, u.email as staff_email,
      coalesce(s.email, (select ou.email from salon_members om join users ou on ou.id = om.user_id
                         where om.salon_id = s.id and om.role = 'OWNER' and om.removed_at is null
                         order by om.created_at limit 1)) as owner_email
    from salon_members m join users u on u.id = m.user_id join salons s on s.id = m.salon_id
    where m.salon_id = ${salonId} and m.user_id = ${userId}`;
  return r ?? null;
}

/** A team member asks for time off; the owner is emailed. */
export async function requestTimeOff(
  salonId: string,
  userId: string,
  input: unknown
): Promise<Result<{ id: string }>> {
  const r = toRange(input, istToday());
  if (!r.ok) return r;
  if (await overlapsOwn(salonId, userId, r.startsAt, r.endsAt))
    return { ok: false, error: 'You already have time off asked for or approved then.' };
  const [row] = await sql<{ id: string }[]>`
    insert into staff_time_off (salon_id, user_id, starts_at, ends_at, all_day, kind, note, status, requested_by)
    values (${salonId}, ${userId}, ${r.startsAt}, ${r.endsAt}, ${r.d.allDay}, ${r.d.kind},
            ${r.d.note || null}, 'PENDING', ${userId})
    returning id`;
  await audit({
    actorId: userId,
    action: 'time_off.requested',
    targetType: 'time_off',
    targetId: row.id,
    salonId,
  });
  const p = await people(salonId, userId);
  if (p?.owner_email) {
    const when = rangeLabel({ startsAt: r.startsAt, endsAt: r.endsAt, allDay: r.d.allDay });
    const { html, text } = renderEmail({
      preheader: `${p.name} asked for time off: ${when}.`,
      heading: `${p.name} asked for time off`,
      paragraphs: [`${p.name} would like time off from ${p.salon}.`],
      details: [
        ['When', when],
        ['Reason', kindLabel(r.d.kind)],
        ...(r.d.note ? ([['Note', r.d.note]] as [string, string][]) : []),
      ],
      button: { label: 'Approve or decline', url: appUrl('/partner/dashboard/schedule') },
    });
    await sendEmail({
      to: p.owner_email,
      subject: `${p.name} asked for time off — ${when}`,
      text,
      html,
      kind: 'TIME_OFF_REQUEST',
      userId,
    });
  }
  return { ok: true, id: row.id };
}

/** The owner adds time off for someone (approved at once). Returns bookings it clashes with. */
export async function addTimeOff(
  salonId: string,
  actorId: string,
  userId: string,
  input: unknown
): Promise<Result<{ id: string; clashes: Clash[] }>> {
  const [member] =
    await sql`select 1 from salon_members where salon_id = ${salonId} and user_id = ${userId} and removed_at is null`;
  if (!member) return { ok: false, error: 'This team member was not found.' };
  const r = toRange(input, addDays(istToday(), -30));
  if (!r.ok) return r;
  if (await overlapsOwn(salonId, userId, r.startsAt, r.endsAt))
    return { ok: false, error: 'They already have time off asked for or approved then.' };
  const [row] = await sql<{ id: string }[]>`
    insert into staff_time_off (salon_id, user_id, starts_at, ends_at, all_day, kind, note, status,
                                requested_by, decided_by, decided_at)
    values (${salonId}, ${userId}, ${r.startsAt}, ${r.endsAt}, ${r.d.allDay}, ${r.d.kind},
            ${r.d.note || null}, 'APPROVED', ${actorId}, ${actorId}, now())
    returning id`;
  await audit({
    actorId,
    action: 'time_off.added',
    targetType: 'time_off',
    targetId: row.id,
    salonId,
    meta: { userId },
  });
  return { ok: true, id: row.id, clashes: await clashes(salonId, userId, r.startsAt, r.endsAt) };
}

/** Approve or decline a request; the team member is emailed. */
export async function decideTimeOff(
  salonId: string,
  actorId: string,
  id: string,
  approve: boolean,
  note: string
): Promise<Result<{ clashes: Clash[] }>> {
  const decision = String(note ?? '')
    .trim()
    .slice(0, 300);
  const [t] = await sql<
    { user_id: string; starts_at: Date; ends_at: Date; all_day: boolean; kind: string }[]
  >`
    update staff_time_off set status = ${approve ? 'APPROVED' : 'REJECTED'}, decided_by = ${actorId},
      decided_at = now(), decision_note = ${decision || null}
    where id = ${id} and salon_id = ${salonId} and status = 'PENDING'
    returning user_id, starts_at, ends_at, all_day, kind`;
  if (!t) return { ok: false, error: 'This request was already answered or cancelled.' };
  await audit({
    actorId,
    action: approve ? 'time_off.approved' : 'time_off.rejected',
    targetType: 'time_off',
    targetId: id,
    salonId,
  });
  const p = await people(salonId, t.user_id);
  if (p?.staff_email) {
    const when = rangeLabel({ startsAt: t.starts_at, endsAt: t.ends_at, allDay: t.all_day });
    const { html, text } = renderEmail({
      preheader: approve ? `Your time off is approved: ${when}.` : `About your time off: ${when}.`,
      heading: approve ? 'Your time off is approved' : 'Your time off wasn’t approved',
      greeting: `Hi ${p.name.split(' ')[0]},`,
      paragraphs: [
        approve
          ? `${p.salon} approved your time off. You won’t be booked then.`
          : `${p.salon} couldn’t approve your time off this time.`,
      ],
      details: [
        ['When', when],
        ['Reason', kindLabel(t.kind)],
      ],
      quote: decision || undefined,
      button: { label: 'See your time off', url: appUrl('/staff/time-off') },
    });
    await sendEmail({
      to: p.staff_email,
      subject: approve ? `Time off approved — ${when}` : `Time off not approved — ${when}`,
      text,
      html,
      kind: approve ? 'TIME_OFF_APPROVED' : 'TIME_OFF_REJECTED',
      userId: t.user_id,
      createdBy: actorId,
      fromName: `${p.salon} via Sanwaro`,
      replyTo: p.owner_email,
    });
  }
  return {
    ok: true,
    clashes: approve ? await clashes(salonId, t.user_id, t.starts_at, t.ends_at) : [],
  };
}

/** Owners cancel any; a team member only their own, before it has ended. */
export async function cancelTimeOff(
  salonId: string,
  actorId: string,
  id: string,
  asOwner: boolean
): Promise<Result> {
  const rows = await sql`
    update staff_time_off set status = 'CANCELLED', decided_by = coalesce(decided_by, ${actorId}),
      decided_at = coalesce(decided_at, now())
    where id = ${id} and salon_id = ${salonId} and status in ('PENDING', 'APPROVED') and ends_at > now()
      ${asOwner ? sql`` : sql`and user_id = ${actorId}`}
    returning id`;
  if (!rows.length) return { ok: false, error: 'This time off can’t be cancelled any more.' };
  await audit({
    actorId,
    action: 'time_off.cancelled',
    targetType: 'time_off',
    targetId: id,
    salonId,
  });
  return { ok: true };
}

export async function pendingTimeOff(salonId: string) {
  const [r] = await sql<{ n: number }[]>`
    select count(*)::int as n from staff_time_off where salon_id = ${salonId} and status = 'PENDING'`;
  return r.n;
}
