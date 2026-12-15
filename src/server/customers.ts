import 'server-only';
import { z } from 'zod';
import { sql } from './db';
import { audit } from './audit';
import { normalizeIndianPhone } from './phone';
import { customerHoldings, type Holding } from './packages';
import { customerPoints } from './loyalty';
import { SEG, SEGMENTS, isSegment, type SegmentKey, type Stage } from '@/lib/clients';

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
  stage: Stage;
  vip: boolean;
  noShowRisk: boolean;
  noShows: number;
  blocked: boolean;
}

export type CustomerSort = 'recent' | 'away' | 'visits' | 'spent' | 'name';
export type CustomerView = 'active' | 'blocked';

export interface CustomerFilters {
  q: string;
  sort: CustomerSort;
  segment: SegmentKey;
  view: CustomerView;
  page: number;
}

export interface CustomerList {
  rows: CustomerRow[];
  /** Rows matching the filters (for paging). */
  matching: number;
  counts: Record<SegmentKey, number>;
  blocked: number;
  kpi: {
    total: number;
    avgLifetime: number;
    repeatRate: number | null;
    atRisk: number;
    atRiskSpend: number;
    newThisMonth: number;
  };
  anonymousVisits: number;
}

export const CUSTOMER_PAGE = 50;
const SORTS: CustomerSort[] = ['recent', 'away', 'visits', 'spent', 'name'];

export function parseCustomerFilters(sp: Record<string, string | undefined>): CustomerFilters {
  return {
    q: (sp.q ?? '').trim().slice(0, 40),
    sort: SORTS.find((x) => x === sp.sort) ?? 'recent',
    segment: isSegment(sp.segment) ? sp.segment : 'all',
    view: sp.view === 'blocked' ? 'blocked' : 'active',
    page: Math.max(1, Math.min(1000, Number(sp.page) || 1)),
  };
}

/**
 * One row per client with a phone: visits (finished appointments + counter sales), lifetime
 * spend (every bill not voided, tips left out), no-shows, and their stage and flags.
 */
function segmented(salonId: string) {
  const days = (n: number) => sql`make_interval(days => ${n}::int)`;
  return sql`
    with act as (
      select a.customer_id, coalesce(a.finished_at, a.starts_at) as at from appointments a
      where a.salon_id = ${salonId} and a.status = 'COMPLETED' and a.customer_id is not null
      union all
      select b.customer_id, b.paid_at from bills b
      where b.salon_id = ${salonId} and b.voided_at is null and b.appointment_id is null
        and b.customer_id is not null),
    v as (select customer_id, count(*)::int as visits, min(at) as first_at, max(at) as last_at
          from act group by customer_id),
    ns as (select customer_id, count(*) filter (where status = 'NO_SHOW')::int as no_shows,
                  count(*) filter (where status in ('COMPLETED', 'NO_SHOW'))::int as booked
           from appointments where salon_id = ${salonId} and source <> 'WALK_IN' group by customer_id),
    sp as (select customer_id, sum(total)::int as spent from bills
           where salon_id = ${salonId} and voided_at is null and customer_id is not null group by customer_id),
    base as (
      select c.id, c.name, c.phone, c.notes, c.blocked_at, c.blocked_reason, c.created_at,
             coalesce(v.visits, 0) as visits, coalesce(sp.spent, 0) as spent, v.first_at, v.last_at,
             coalesce(ns.no_shows, 0) as no_shows, coalesce(ns.booked, 0) as booked
      from customers c
      left join v on v.customer_id = c.id
      left join sp on sp.customer_id = c.id
      left join ns on ns.customer_id = c.id
      where c.salon_id = ${salonId} and c.phone is not null),
    p as (select coalesce(percentile_cont(${SEG.vipPercentile}::float8) within group (order by spent), 0) as top
          from base where spent > 0 and blocked_at is null),
    seg as (
      select base.*,
        case when visits = 0 then 'NONE'
             when first_at >= now() - ${days(SEG.newDays)} then 'NEW'
             when last_at < now() - ${days(SEG.lapsedDays)} then case when visits = 1 then 'ONE_TIME' else 'LAPSED' end
             when last_at < now() - ${days(SEG.riskDays)} then case when visits = 1 then 'ONE_TIME' else 'AT_RISK' end
             when visits = 1 then 'NEW'
             else 'REGULAR' end as stage,
        (visits >= ${SEG.vipMinVisits} and spent > 0 and spent >= p.top) as vip,
        (no_shows >= ${SEG.noShowCount} or (no_shows >= 1 and no_shows * 3 >= booked)) as no_show_risk
      from base, p)`;
}

function segmentCond(k: SegmentKey) {
  switch (k) {
    case 'all':
      return sql`true`;
    case 'vip':
      return sql`vip`;
    case 'no_show':
      return sql`no_show_risk`;
    default:
      return sql`stage = ${k.toUpperCase()}`;
  }
}

function searchCond(q: string) {
  if (!q) return sql`true`;
  const digits = q.replace(/\D/g, '');
  return sql`(lower(name) like ${`%${q.toLowerCase()}%`}
              ${digits.length >= 3 ? sql`or phone like ${`%${digits}%`}` : sql``})`;
}

export async function listCustomers(
  salonId: string,
  f: CustomerFilters,
  pageSize = CUSTOMER_PAGE
): Promise<CustomerList> {
  const order = {
    recent: sql`last_at desc nulls last, lower(name)`,
    away: sql`last_at asc nulls last, lower(name)`,
    visits: sql`visits desc, last_at desc nulls last`,
    spent: sql`spent desc, last_at desc nulls last`,
    name: sql`lower(name)`,
  }[f.sort];
  const viewCond = f.view === 'blocked' ? sql`blocked_at is not null` : sql`blocked_at is null`;
  const where = sql`${viewCond} and ${f.view === 'blocked' ? sql`true` : segmentCond(f.segment)} and ${searchCond(f.q)}`;

  const [rows, [c], [anon]] = await Promise.all([
    sql<CustomerRow[]>`
      ${segmented(salonId)}
      select id, name, phone, visits, spent, last_at as "lastVisitAt", first_at as "firstVisitAt",
             (coalesce(notes, '') <> '') as "hasNotes", stage, vip, no_show_risk as "noShowRisk",
             no_shows as "noShows", (blocked_at is not null) as blocked
      from seg where ${where}
      order by ${order}
      limit ${pageSize} offset ${(f.page - 1) * pageSize}`,
    sql<Record<string, number>[]>`
      ${segmented(salonId)}
      select
        count(*) filter (where blocked_at is null and ${where})::int as matching_active,
        count(*) filter (where blocked_at is not null and ${searchCond(f.q)})::int as matching_blocked,
        count(*) filter (where blocked_at is null)::int as "all",
        count(*) filter (where blocked_at is null and stage = 'NEW')::int as "new",
        count(*) filter (where blocked_at is null and stage = 'REGULAR')::int as regular,
        count(*) filter (where blocked_at is null and vip)::int as vip,
        count(*) filter (where blocked_at is null and stage = 'AT_RISK')::int as at_risk,
        count(*) filter (where blocked_at is null and stage = 'LAPSED')::int as lapsed,
        count(*) filter (where blocked_at is null and stage = 'ONE_TIME')::int as one_time,
        count(*) filter (where blocked_at is null and no_show_risk)::int as no_show,
        count(*) filter (where blocked_at is null and stage = 'NONE')::int as "none",
        count(*) filter (where blocked_at is not null)::int as blocked,
        coalesce(round(avg(spent) filter (where blocked_at is null and visits > 0)), 0)::int as avg_lifetime,
        count(*) filter (where blocked_at is null and visits > 0)::int as visited,
        count(*) filter (where blocked_at is null and visits >= 2)::int as repeat,
        coalesce(sum(spent) filter (where blocked_at is null and stage = 'AT_RISK'), 0)::int as at_risk_spend,
        count(*) filter (where blocked_at is null and first_at >=
          date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')::int as new_month
      from seg`,
    sql<{ n: number }[]>`
      select count(*)::int as n from appointments a join customers c on c.id = a.customer_id
      where a.salon_id = ${salonId} and a.status = 'COMPLETED' and c.phone is null`,
  ]);

  const counts = Object.fromEntries(SEGMENTS.map((s) => [s.key, c[s.key] ?? 0])) as Record<
    SegmentKey,
    number
  >;
  return {
    rows,
    matching: f.view === 'blocked' ? c.matching_blocked : c.matching_active,
    counts,
    blocked: c.blocked,
    kpi: {
      total: c.all,
      avgLifetime: c.avg_lifetime,
      repeatRate: c.visited ? Math.round((c.repeat * 100) / c.visited) : null,
      atRisk: c.at_risk,
      atRiskSpend: c.at_risk_spend,
      newThisMonth: c.new_month,
    },
    anonymousVisits: anon.n,
  };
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
  visitCount: number;
  spent: number;
  avgBill: number;
  avgGapDays: number | null;
  firstVisitAt: Date | null;
  lastVisitAt: Date | null;
  stage: Stage;
  vip: boolean;
  noShowRisk: boolean;
  noShows: number;
  blocked: boolean;
  blockedReason: string | null;
  blockedAt: Date | null;
  /** When the client stopped WhatsApp messages, and how (REPLY = they sent STOP). */
  waOptedOutAt: Date | null;
  waOptOutSource: 'REPLY' | 'OWNER' | null;
  favouriteStylist: string | null;
  /** Packages and memberships bought, live ones first. */
  holdings: Holding[];
  loyalty: Awaited<ReturnType<typeof customerPoints>>;
}

export async function getCustomer(
  salonId: string,
  customerId: string
): Promise<CustomerDetail | null> {
  const [c] = await sql<
    Omit<
      CustomerDetail,
      'visits' | 'favouriteStylist' | 'avgBill' | 'avgGapDays' | 'holdings' | 'loyalty'
    >[]
  >`
    ${segmented(salonId)}
    select seg.id, seg.name, seg.phone, coalesce(seg.notes, '') as notes,
           cu.notes_updated_at as "notesUpdatedAt", u.name as "notesBy",
           seg.visits as "visitCount", seg.spent, seg.first_at as "firstVisitAt", seg.last_at as "lastVisitAt",
           seg.stage, seg.vip, seg.no_show_risk as "noShowRisk", seg.no_shows as "noShows",
           (seg.blocked_at is not null) as blocked, seg.blocked_reason as "blockedReason",
           seg.blocked_at as "blockedAt", cu.wa_opted_out_at as "waOptedOutAt",
           cu.wa_opt_out_source as "waOptOutSource"
    from seg join customers cu on cu.id = seg.id left join users u on u.id = cu.notes_updated_by
    where seg.id = ${customerId}`;
  if (!c) return null;
  const visits = await sql<CustomerVisit[]>`
    select * from (
      select a.id, coalesce(a.finished_at, a.started_at, a.starts_at) as date, a.status::text as status,
             a.source::text as source, split_part(coalesce(m.display_name, su.name), ' ', 1) as stylist,
             coalesce((select array_agg(i.name || case when i.qty > 1 then ' ×' || i.qty else '' end order by i.position)
                       from bill_items i where i.bill_id = b.id),
                      (select array_agg(sv.name order by sv.name) from appointment_services x
                       join services sv on sv.id = x.service_id where x.appointment_id = a.id), '{}') as services,
             b.total, b.payment_mode::text as mode, b.bill_no as "billNo", b.receipt_code as "receiptCode"
      from appointments a
      left join users su on su.id = a.staff_id
      left join salon_members m on m.salon_id = a.salon_id and m.user_id = a.staff_id
      left join bills b on b.appointment_id = a.id and b.voided_at is null
      where a.salon_id = ${salonId} and a.customer_id = ${customerId}
      union all
      -- Counter sales (products) have no visit of their own.
      select b.id, b.paid_at, 'SALE', 'COUNTER', null,
             coalesce((select array_agg(i.name || case when i.qty > 1 then ' ×' || i.qty else '' end order by i.position)
                       from bill_items i where i.bill_id = b.id), '{}'),
             b.total, b.payment_mode::text, b.bill_no, b.receipt_code
      from bills b
      where b.salon_id = ${salonId} and b.customer_id = ${customerId} and b.appointment_id is null
        and b.voided_at is null
    ) x
    order by date desc
    limit 100`;
  const [holdings, loyalty] = await Promise.all([
    customerHoldings(salonId, customerId),
    customerPoints(salonId, customerId),
  ]);
  const done = visits.filter((v) => v.status === 'COMPLETED');
  const counts = new Map<string, number>();
  for (const v of done) if (v.stylist) counts.set(v.stylist, (counts.get(v.stylist) ?? 0) + 1);
  const fav = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  const span =
    c.firstVisitAt && c.lastVisitAt
      ? (new Date(c.lastVisitAt).getTime() - new Date(c.firstVisitAt).getTime()) / 86400000
      : 0;
  return {
    ...c,
    visits,
    avgBill: c.visitCount ? Math.round(c.spent / c.visitCount) : 0,
    avgGapDays: c.visitCount >= 2 ? Math.round(span / (c.visitCount - 1)) : null,
    favouriteStylist: fav && done.length >= 2 ? fav[0] : null,
    holdings,
    loyalty,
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

/** Owner only (checked by the caller). A blocked client can't book online; the desk is warned. */
export async function setCustomerBlocked(
  salonId: string,
  actorId: string,
  customerId: string,
  blocked: boolean,
  reason = ''
): Promise<CustomerResult> {
  const why = reason.trim().slice(0, 200);
  if (blocked && why.length < 3) return { ok: false, error: 'Write a short reason.' };
  const [row] = await sql<{ name: string }[]>`
    update customers set
      blocked_at = ${blocked ? sql`now()` : null},
      blocked_reason = ${blocked ? why : null},
      blocked_by = ${blocked ? actorId : null},
      updated_at = now()
    where id = ${customerId} and salon_id = ${salonId}
    returning name`;
  if (!row) return { ok: false, error: 'This customer was not found.' };
  await audit({
    actorId,
    action: blocked ? 'customer.blocked' : 'customer.unblocked',
    targetType: 'customer',
    targetId: customerId,
    salonId,
    meta: { name: row.name, reason: blocked ? why : undefined },
  });
  return { ok: true };
}

/** Splits CSV text into rows; handles quotes, doubled quotes and commas inside quotes. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',' || ch === ';' || ch === '\t') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
}

export interface ImportResult {
  ok: true;
  added: number;
  updated: number;
  skipped: { line: number; reason: string }[];
}

export const IMPORT_MAX_ROWS = 5000;

/**
 * Adds clients from a CSV (from a phone's contacts or another salon app). Columns are found by
 * their heading (name, mobile/phone/number, notes); without headings: name, then mobile.
 * Existing clients (same mobile) keep their name and notes; only blanks are filled.
 */
export async function importCustomers(
  salonId: string,
  actorId: string,
  text: string
): Promise<ImportResult | { ok: false; error: string }> {
  if (text.length > 1_000_000) return { ok: false, error: 'The file is larger than 1 MB.' };
  const rows = parseCsv(text.replace(/^\uFEFF/, ''));
  if (!rows.length) return { ok: false, error: 'The file is empty.' };

  const head = rows[0].map((h) => h.toLowerCase());
  const find = (re: RegExp) => head.findIndex((h) => re.test(h));
  let nameCol = find(/name/);
  let phoneCol = find(/mobile|phone|number|contact/);
  const notesCol = find(/note|remark|comment/);
  const hasHeader = nameCol >= 0 || phoneCol >= 0;
  if (!hasHeader) {
    nameCol = 0;
    phoneCol = 1;
  } else if (nameCol < 0 || phoneCol < 0) {
    return { ok: false, error: 'Add a “Name” and a “Mobile” column heading.' };
  }
  const body = rows.slice(hasHeader ? 1 : 0);
  if (body.length > IMPORT_MAX_ROWS)
    return {
      ok: false,
      error: `Up to ${IMPORT_MAX_ROWS.toLocaleString('en-IN')} clients at a time.`,
    };

  const names: string[] = [];
  const phones: string[] = [];
  const notes: (string | null)[] = [];
  const skipped: ImportResult['skipped'] = [];
  const seen = new Set<string>();
  body.forEach((r, i) => {
    const line = i + (hasHeader ? 2 : 1);
    const phone = normalizeIndianPhone(r[phoneCol] ?? '');
    const name = (r[nameCol] ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!phone) return skipped.push({ line, reason: 'Mobile number missing or wrong' });
    if (seen.has(phone)) return skipped.push({ line, reason: 'Same mobile twice in the file' });
    seen.add(phone);
    names.push(name || 'Client');
    phones.push(phone);
    notes.push(notesCol >= 0 && r[notesCol] ? r[notesCol].slice(0, 1000) : null);
  });
  if (!phones.length) return { ok: true, added: 0, updated: 0, skipped };

  const res = await sql<{ inserted: boolean }[]>`
    insert into customers (salon_id, name, phone, notes, imported_at, user_id)
    select ${salonId}, x.name, x.phone, x.notes, now(), (select id from users u where u.phone = x.phone)
    from unnest(${names}::text[], ${phones}::text[], ${notes}::text[]) as x(name, phone, notes)
    on conflict (salon_id, phone) where phone is not null
    do update set
      name = case when customers.name in ('Walk-in', 'Client', '') then excluded.name else customers.name end,
      notes = coalesce(customers.notes, excluded.notes),
      updated_at = now()
    returning (xmax = 0) as inserted`;
  const added = res.filter((r) => r.inserted).length;
  await audit({
    actorId,
    action: 'customers.imported',
    targetType: 'salon',
    targetId: salonId,
    salonId,
    meta: { added, updated: res.length - added, skipped: skipped.length },
  });
  return { ok: true, added, updated: res.length - added, skipped: skipped.slice(0, 20) };
}

export interface SegmentMember {
  id: string;
  name: string;
  phone: string;
  lastAt: Date | null;
}

/** Clients in a segment who can get WhatsApp messages: not blocked, not opted out. */
export async function segmentMembers(salonId: string, segment: SegmentKey) {
  const [members, [skipped]] = await Promise.all([
    sql<SegmentMember[]>`
      ${segmented(salonId)}
      select seg.id, seg.name, seg.phone, seg.last_at as "lastAt"
      from seg join customers c on c.id = seg.id
      where seg.blocked_at is null and c.wa_opted_out_at is null and ${segmentCond(segment)}`,
    sql<{ optedOut: number; blocked: number }[]>`
      ${segmented(salonId)}
      select count(*) filter (where c.wa_opted_out_at is not null and seg.blocked_at is null)::int as "optedOut",
             count(*) filter (where seg.blocked_at is not null)::int as blocked
      from seg join customers c on c.id = seg.id
      where ${segmentCond(segment)}`,
  ]);
  return { members, skipped };
}
