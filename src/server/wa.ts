import { getEntitlements } from './entitlements';
import { PRO_AUTOMATIONS } from '@/lib/plans';
import 'server-only';
import { after } from 'next/server';
import { z } from 'zod';
import { sql } from './db';
import { audit } from './audit';
import { appUrl } from './notify';
import { randomToken } from './crypto';
import { segmentMembers } from './customers';
import {
  drainQueue,
  enqueue,
  submitToMeta,
  templateStatusFromMeta,
  type QueuedMessage,
} from './whatsapp';
import {
  AUTOMATIONS,
  bodyProblem,
  parseBody,
  renderBody,
  type AutomationKey,
  type WaCategory,
  type WaMessageStatus,
  type WaTemplateStatus,
} from '@/lib/whatsapp';
import { SEG, isSegment, type SegmentKey } from '@/lib/clients';

/**
 * WhatsApp for a salon: its templates, campaigns to client segments, the automatic messages
 * it has switched on, and the message log. Sending itself is in ./whatsapp.
 */

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const IST = 'Asia/Kolkata';
const fmt = (opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-IN', { timeZone: IST, ...opts });
const dayLabel = (d: Date) => fmt({ day: 'numeric', month: 'short' }).format(d);
const timeLabel = (d: Date) =>
  fmt({ hour: 'numeric', minute: '2-digit', hour12: true })
    .format(d)
    .replace(/\s?(am|pm)$/i, (m) => ` ${m.trim().toLowerCase()}`);
const istDate = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: IST }).format(d);

/** "today at 4:30 pm", "tomorrow at 11:00 am" or "Tue, 23 Dec at 4:30 pm". */
export function whenLabel(at: Date, now = new Date()) {
  const day = istDate(at);
  const today = istDate(now);
  const tomorrow = istDate(new Date(now.getTime() + 864e5));
  const d =
    day === today
      ? 'today'
      : day === tomorrow
        ? 'tomorrow'
        : fmt({ weekday: 'short', day: 'numeric', month: 'short' }).format(at);
  return `${d} at ${timeLabel(at)}`;
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] || 'there';

/** Runs after the response is sent when there is a request; otherwise not at all. */
function soon(fn: () => Promise<unknown>) {
  try {
    after(() => fn().catch((e) => console.error('whatsapp send failed', e)));
  } catch {
    // Not inside a request (a script or test): the dispatcher sends it on its next run.
  }
}

// ---- templates --------------------------------------------------------------------------------

export interface WaTemplate {
  id: string;
  builtIn: boolean;
  name: string;
  label: string;
  language: 'en' | 'hi';
  category: WaCategory;
  body: string;
  footer: string | null;
  fields: string[];
  status: WaTemplateStatus;
  rejectedReason: string | null;
  submittedAt: Date | null;
  updatedAt: Date;
  campaigns: number;
}

const templateCols = sql`
  t.id, t.salon_id is null as "builtIn", t.name, t.label, t.language, t.category, t.body, t.footer,
  t.fields, t.status, t.rejected_reason as "rejectedReason", t.submitted_at as "submittedAt",
  t.updated_at as "updatedAt",
  (select count(*)::int from wa_campaigns c where c.template_id = t.id) as campaigns`;

/** The salon's own templates first, then the built-in ones. Asks Meta about any under review. */
export async function listTemplates(salonId: string): Promise<WaTemplate[]> {
  const pending = await sql<{ id: string; meta_id: string }[]>`
    select id, meta_id from wa_templates
    where salon_id = ${salonId} and status = 'PENDING' and meta_id is not null`;
  for (const p of pending) {
    try {
      const s = await templateStatusFromMeta(p.meta_id);
      const status = s ? metaStatus(s.status) : null;
      if (status && status !== 'PENDING')
        await sql`update wa_templates set status = ${status}, rejected_reason = ${s?.rejected_reason ?? null},
                    updated_at = now() where id = ${p.id} and status = 'PENDING'`;
    } catch (e) {
      console.error('template status check failed', e);
    }
  }
  return sql<WaTemplate[]>`
    select ${templateCols} from wa_templates t
    where t.salon_id = ${salonId} or t.salon_id is null
    order by t.salon_id is null, t.created_at desc`;
}

export function metaStatus(s: string): WaTemplateStatus {
  const u = s.toUpperCase();
  if (u === 'APPROVED') return 'APPROVED';
  if (u === 'REJECTED') return 'REJECTED';
  if (u === 'PAUSED' || u === 'DISABLED') return 'PAUSED';
  return 'PENDING';
}

const templateInput = z.object({
  id: z.string().uuid().optional(),
  label: z
    .string()
    .trim()
    .min(2, 'Give the template a name.')
    .max(60, 'Keep the name under 60 letters.'),
  category: z.enum(['MARKETING', 'UTILITY']),
  language: z.enum(['en', 'hi']).default('en'),
  body: z
    .string()
    .trim()
    .min(10, 'Write the message.')
    .max(1024, 'WhatsApp allows up to 1,024 letters.'),
  footer: z
    .string()
    .trim()
    .max(60, 'Keep the footer under 60 letters.')
    .optional()
    .transform((v) => v || null),
});

/** A name Meta accepts and no other salon uses: s_<label>_<random>. */
function templateName(label: string) {
  const words = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 30);
  const tail =
    randomToken(6)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 6) || 'x';
  return `s_${words || 'msg'}_${tail}`;
}

export async function saveTemplate(
  salonId: string,
  actorId: string,
  input: unknown
): Promise<Result<{ id: string }>> {
  const parsed = templateInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;
  const problem = bodyProblem(d.body);
  if (problem) return { ok: false, error: problem };
  const { fields } = parseBody(d.body);

  if (d.id) {
    const rows = await sql`
      update wa_templates set label = ${d.label}, category = ${d.category}, language = ${d.language},
        body = ${d.body}, footer = ${d.footer}, fields = ${fields}, status = 'DRAFT',
        rejected_reason = null, updated_at = now()
      where id = ${d.id} and salon_id = ${salonId} and status in ('DRAFT', 'REJECTED')
      returning id`;
    if (!rows.length)
      return {
        ok: false,
        error: 'Only a draft or a rejected template can be changed. Make a new one instead.',
      };
    return { ok: true, id: d.id };
  }

  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from wa_templates where salon_id = ${salonId}`;
  if (n >= 50)
    return { ok: false, error: 'You can keep up to 50 templates. Delete an old one first.' };
  const [row] = await sql<{ id: string }[]>`
    insert into wa_templates (salon_id, name, label, language, category, body, footer, fields, created_by)
    values (${salonId}, ${templateName(d.label)}, ${d.label}, ${d.language}, ${d.category}, ${d.body},
            ${d.footer}, ${fields}, ${actorId})
    returning id`;
  await audit({
    actorId,
    action: 'whatsapp.template_created',
    targetType: 'wa_template',
    targetId: row.id,
    salonId,
  });
  return { ok: true, id: row.id };
}

/** Sends a draft (or a rejected one, fixed) to Meta for review. */
export async function submitTemplate(
  salonId: string,
  actorId: string,
  id: string
): Promise<Result<{ status: WaTemplateStatus }>> {
  const [t] = await sql<
    {
      name: string;
      label: string;
      language: string;
      category: string;
      body: string;
      footer: string | null;
      status: string;
      meta_id: string | null;
    }[]
  >`select name, label, language, category, body, footer, status, meta_id from wa_templates
    where id = ${id} and salon_id = ${salonId}`;
  if (!t) return { ok: false, error: 'That template was not found.' };
  if (t.status !== 'DRAFT' && t.status !== 'REJECTED')
    return { ok: false, error: 'This template is already with Meta.' };
  const problem = bodyProblem(t.body);
  if (problem) return { ok: false, error: problem };
  const { meta, fields } = parseBody(t.body);
  // Meta keeps a rejected name, so a fixed template goes in under a new one.
  const name = t.meta_id ? templateName(t.label) : t.name;
  let res: { id: string; status: string };
  try {
    res = await submitToMeta({
      name,
      language: t.language,
      category: t.category,
      meta,
      fields,
      footer: t.footer,
    });
  } catch (e) {
    return { ok: false, error: `WhatsApp said: ${(e as Error).message}` };
  }
  const status = metaStatus(res.status);
  await sql`
    update wa_templates set name = ${name}, fields = ${fields}, status = ${status}, meta_id = ${res.id},
      rejected_reason = null, submitted_at = now(), updated_at = now()
    where id = ${id}`;
  await audit({
    actorId,
    action: 'whatsapp.template_submitted',
    targetType: 'wa_template',
    targetId: id,
    salonId,
    meta: { status },
  });
  return { ok: true, status };
}

export async function deleteTemplate(
  salonId: string,
  actorId: string,
  id: string
): Promise<Result> {
  const [t] = await sql<{ campaigns: number }[]>`
    select (select count(*)::int from wa_campaigns c where c.template_id = t.id) as campaigns
    from wa_templates t where t.id = ${id} and t.salon_id = ${salonId}`;
  if (!t) return { ok: false, error: 'That template was not found.' };
  if (t.campaigns)
    return { ok: false, error: 'A campaign used this template, so it stays on record.' };
  await sql`delete from wa_templates where id = ${id} and salon_id = ${salonId}`;
  await audit({
    actorId,
    action: 'whatsapp.template_deleted',
    targetType: 'wa_template',
    targetId: id,
    salonId,
  });
  return { ok: true };
}

/** Templates a campaign can use: the salon's own approved ones and built-in marketing ones. */
export async function campaignTemplates(salonId: string) {
  return sql<WaTemplate[]>`
    select ${templateCols} from wa_templates t
    where t.status = 'APPROVED'
      and (t.salon_id = ${salonId} or (t.salon_id is null and t.category = 'MARKETING'))
    order by t.salon_id is null, t.label`;
}

// ---- campaigns --------------------------------------------------------------------------------

export async function audienceSize(salonId: string, segment: SegmentKey) {
  const { members, skipped } = await segmentMembers(salonId, segment);
  return { count: members.length, optedOut: skipped.optedOut, blocked: skipped.blocked };
}

const campaignInput = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Give the campaign a name.')
    .max(60, 'Keep the name under 60 letters.'),
  templateId: z.string().uuid('Pick a template.'),
  segment: z.string().refine(isSegment, 'Pick who it goes to.'),
  sendAt: z
    .string()
    .datetime({ offset: true })
    .nullish()
    .transform((v) => (v ? new Date(v) : null)),
});

export async function createCampaign(
  salonId: string,
  actorId: string,
  input: unknown
): Promise<Result<{ id: string; recipients: number; scheduled: boolean }>> {
  const parsed = campaignInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;
  const [t] = await sql<{ id: string }[]>`
    select id from wa_templates
    where id = ${d.templateId} and status = 'APPROVED'
      and (salon_id = ${salonId} or (salon_id is null and category = 'MARKETING'))`;
  if (!t) return { ok: false, error: 'Pick a template WhatsApp has approved.' };

  const now = Date.now();
  const scheduled = !!d.sendAt && d.sendAt.getTime() > now + 2 * 60_000;
  if (d.sendAt && d.sendAt.getTime() > now + 30 * 864e5)
    return { ok: false, error: 'Schedule it within the next 30 days.' };
  if (d.sendAt && d.sendAt.getTime() < now - 5 * 60_000)
    return { ok: false, error: 'That time has passed. Pick a later one, or send now.' };

  const { count } = await audienceSize(salonId, d.segment as SegmentKey);
  if (!count) return { ok: false, error: 'No one in that group can get WhatsApp messages.' };

  const [c] = await sql<{ id: string }[]>`
    insert into wa_campaigns (salon_id, name, template_id, segment, status, send_at, created_by)
    values (${salonId}, ${d.name}, ${t.id}, ${d.segment}, 'SCHEDULED',
            ${scheduled ? d.sendAt : sql`now()`}, ${actorId})
    returning id`;
  await audit({
    actorId,
    action: 'whatsapp.campaign_created',
    targetType: 'wa_campaign',
    targetId: c.id,
    salonId,
    meta: { segment: d.segment, scheduled, sendAt: d.sendAt?.toISOString() ?? null },
  });
  if (scheduled) return { ok: true, id: c.id, recipients: count, scheduled };

  const recipients = await queueCampaign(c.id);
  soon(() => drainQueue(500, c.id));
  return { ok: true, id: c.id, recipients, scheduled };
}

/** Puts a campaign's messages in the queue, once. Returns how many. */
export async function queueCampaign(campaignId: string): Promise<number> {
  return sql.begin(async (tx) => {
    const [c] = await tx<
      {
        salon_id: string;
        segment: string;
        template_id: string;
        body: string;
        fields: string[];
        salon: string;
        slug: string;
      }[]
    >`select c.salon_id, c.segment, c.template_id, t.body, t.fields, s.name as salon, s.slug
      from wa_campaigns c join wa_templates t on t.id = c.template_id join salons s on s.id = c.salon_id
      where c.id = ${campaignId} and c.status = 'SCHEDULED'
      for update of c`;
    if (!c) return 0;
    const { members } = await segmentMembers(c.salon_id, c.segment as SegmentKey);
    const link = appUrl(`/s/${c.slug}`);
    const msgs: QueuedMessage[] = members.map((m) => {
      const values: Record<string, string> = {
        first_name: firstName(m.name),
        client_name: m.name,
        salon_name: c.salon,
        last_visit: m.lastAt ? dayLabel(m.lastAt) : 'a while ago',
        link,
      };
      return {
        salonId: c.salon_id,
        customerId: m.id,
        phone: m.phone,
        templateId: c.template_id,
        campaignId,
        kind: 'CAMPAIGN',
        params: c.fields.map((f) => values[f] ?? ''),
        body: renderBody(c.body, values),
        dedupeKey: `CAMPAIGN:${campaignId}:${m.id}`,
      };
    });
    const n = await enqueue(tx, msgs);
    await tx`update wa_campaigns set status = ${n ? 'SENDING' : 'SENT'}, queued_at = now(),
               recipients = ${n}, updated_at = now() where id = ${campaignId}`;
    return n;
  });
}

export async function cancelCampaign(
  salonId: string,
  actorId: string,
  id: string
): Promise<Result> {
  const done = await sql.begin(async (tx) => {
    const rows = await tx`
      update wa_campaigns set status = 'CANCELLED', updated_at = now()
      where id = ${id} and salon_id = ${salonId} and status in ('SCHEDULED', 'SENDING')
      returning id`;
    if (!rows.length) return false;
    await tx`update wa_messages set status = 'FAILED', failed_at = now(), error = 'Campaign cancelled'
             where campaign_id = ${id} and status = 'QUEUED'`;
    return true;
  });
  if (!done) return { ok: false, error: 'This campaign has already gone out.' };
  await audit({
    actorId,
    action: 'whatsapp.campaign_cancelled',
    targetType: 'wa_campaign',
    targetId: id,
    salonId,
  });
  return { ok: true };
}

export interface StatusCounts {
  queued: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
}
const countCols = sql`
  count(*) filter (where m.status = 'QUEUED')::int as queued,
  count(*) filter (where m.status in ('SENT', 'DELIVERED', 'READ'))::int as sent,
  count(*) filter (where m.status in ('DELIVERED', 'READ'))::int as delivered,
  count(*) filter (where m.status = 'READ')::int as read,
  count(*) filter (where m.status = 'FAILED')::int as failed`;

export interface WaCampaign extends StatusCounts {
  id: string;
  name: string;
  segment: SegmentKey;
  status: 'SCHEDULED' | 'SENDING' | 'SENT' | 'CANCELLED';
  sendAt: Date;
  recipients: number;
  template: string;
  category: WaCategory;
  createdAt: Date;
}

export async function listCampaigns(salonId: string): Promise<WaCampaign[]> {
  return sql<WaCampaign[]>`
    select c.id, c.name, c.segment, c.status, c.send_at as "sendAt", c.recipients,
           t.label as template, t.category, c.created_at as "createdAt", x.*
    from wa_campaigns c join wa_templates t on t.id = c.template_id
    cross join lateral (select ${countCols} from wa_messages m where m.campaign_id = c.id) x
    where c.salon_id = ${salonId}
    order by c.created_at desc limit 100`;
}

// ---- log and overview -------------------------------------------------------------------------

export interface WaMessageRow {
  id: string;
  kind: string;
  phone: string;
  client: string | null;
  body: string;
  status: WaMessageStatus;
  error: string | null;
  createdAt: Date;
  campaign: string | null;
}

export async function messageLog(
  salonId: string,
  opts: { campaignId?: string; limit?: number } = {}
): Promise<WaMessageRow[]> {
  return sql<WaMessageRow[]>`
    select m.id, m.kind, m.phone, c.name as client, m.body, m.status, m.error,
           m.created_at as "createdAt", cp.name as campaign
    from wa_messages m
    left join customers c on c.id = m.customer_id
    left join wa_campaigns cp on cp.id = m.campaign_id
    where m.salon_id = ${salonId} and m.direction = 'OUT'
      ${opts.campaignId ? sql`and m.campaign_id = ${opts.campaignId}` : sql``}
    order by m.created_at desc limit ${opts.limit ?? 50}`;
}

export interface WaOverview extends StatusCounts {
  total: number;
  marketing: number;
  utility: number;
  optedOut: number;
  byKind: { kind: string; n: number }[];
}

/** The last 30 days. */
export async function waOverview(salonId: string): Promise<WaOverview> {
  const [[row], byKind, [opt]] = await Promise.all([
    sql<(StatusCounts & { total: number; marketing: number; utility: number })[]>`
      select ${countCols}, count(*)::int as total,
        count(*) filter (where t.category = 'MARKETING' and m.status <> 'FAILED')::int as marketing,
        count(*) filter (where t.category = 'UTILITY' and m.status <> 'FAILED')::int as utility
      from wa_messages m left join wa_templates t on t.id = m.template_id
      where m.salon_id = ${salonId} and m.direction = 'OUT' and m.kind <> 'REPLY'
        and m.created_at > now() - interval '30 days'`,
    sql<{ kind: string; n: number }[]>`
      select kind, count(*)::int as n from wa_messages
      where salon_id = ${salonId} and direction = 'OUT' and created_at > now() - interval '30 days'
      group by kind order by n desc`,
    sql<{ n: number }[]>`
      select count(*)::int as n from customers where salon_id = ${salonId} and wa_opted_out_at is not null`,
  ]);
  return { ...row, byKind, optedOut: opt.n };
}

// ---- automatic messages -----------------------------------------------------------------------

export async function getAutomations(salonId: string) {
  const rows = await sql<{ key: AutomationKey; enabled: boolean }[]>`
    select key, enabled from wa_automations where salon_id = ${salonId}`;
  const on = new Map(rows.map((r) => [r.key, r.enabled]));
  return AUTOMATIONS.map((a) => ({ ...a, enabled: on.get(a.key) ?? false }));
}

export async function setAutomation(
  salonId: string,
  actorId: string,
  key: string,
  enabled: boolean
): Promise<Result> {
  if (!AUTOMATIONS.some((a) => a.key === key)) return { ok: false, error: 'Unknown message.' };
  await sql`
    insert into wa_automations (salon_id, key, enabled, updated_by)
    values (${salonId}, ${key}, ${enabled}, ${actorId})
    on conflict (salon_id, key) do update
      set enabled = excluded.enabled, updated_by = excluded.updated_by, updated_at = now()`;
  await audit({
    actorId,
    action: 'whatsapp.automation',
    targetType: 'salon',
    targetId: salonId,
    salonId,
    meta: { key, enabled },
  });
  return { ok: true };
}

/** The built-in template for an automation, if the salon has it on and Meta approved it. */
async function automationTemplate(salonId: string, key: AutomationKey) {
  if (PRO_AUTOMATIONS.includes(key) && !(await getEntitlements(salonId)).pro) return null;
  const a = AUTOMATIONS.find((x) => x.key === key)!;
  const [t] = await sql<{ id: string; body: string; fields: string[] }[]>`
    select t.id, t.body, t.fields from wa_automations w, wa_templates t
    where w.salon_id = ${salonId} and w.key = ${key} and w.enabled
      and t.salon_id is null and t.name = ${a.template} and t.status = 'APPROVED'
    limit 1`;
  return t ?? null;
}

function message(
  t: { id: string; body: string; fields: string[] },
  base: Omit<QueuedMessage, 'templateId' | 'params' | 'body'>,
  values: Record<string, string>
): QueuedMessage {
  return {
    ...base,
    templateId: t.id,
    params: t.fields.map((f) => values[f] ?? ''),
    body: renderBody(t.body, values),
  };
}

interface ApptInfo {
  id: string;
  salon_id: string;
  customer_id: string;
  starts_at: Date;
  name: string;
  phone: string | null;
  has_account: boolean;
  salon: string;
  slug: string;
  stylist: string | null;
  services: string | null;
}

const apptInfo = sql`
  select a.id, a.salon_id, a.customer_id, a.starts_at, c.name, c.phone,
         c.user_id is not null as has_account, s.name as salon, s.slug,
         split_part(coalesce(sm.display_name, u.name, ''), ' ', 1) as stylist,
         (select string_agg(sv.name, ', ' order by sv.name) from appointment_services x
            join services sv on sv.id = x.service_id where x.appointment_id = a.id) as services
  from appointments a
  join customers c on c.id = a.customer_id
  join salons s on s.id = a.salon_id
  left join salon_members sm on sm.salon_id = a.salon_id and sm.user_id = a.staff_id
  left join users u on u.id = a.staff_id`;

function bookingValues(a: ApptInfo, now = new Date()) {
  const what = a.services || 'Your visit';
  return {
    first_name: firstName(a.name),
    salon_name: a.salon,
    when: whenLabel(a.starts_at, now),
    details: a.stylist ? `${what} with ${a.stylist}` : what,
    link: a.has_account ? appUrl(`/bookings/${a.id}`) : appUrl(`/s/${a.slug}`),
  };
}

/** After a booking is made. Never throws: a message is a nice-to-have. */
export async function onBookingConfirmed(appointmentId: string) {
  try {
    const [a] = await sql<ApptInfo[]>`${apptInfo} where a.id = ${appointmentId}`;
    if (!a?.phone) return;
    const t = await automationTemplate(a.salon_id, 'BOOKING_CONFIRMED');
    if (!t) return;
    const n = await enqueue(sql, [
      message(
        t,
        {
          salonId: a.salon_id,
          customerId: a.customer_id,
          phone: a.phone,
          kind: 'BOOKING_CONFIRMED',
          dedupeKey: `BOOKED:${a.id}`,
        },
        bookingValues(a)
      ),
    ]);
    if (n) soon(() => drainQueue(25));
  } catch (e) {
    console.error('whatsapp booking message failed', e);
  }
}

/** After a bill is saved. Never throws. */
export async function onReceipt(billId: string) {
  try {
    const [b] = await sql<
      {
        salon_id: string;
        customer_id: string;
        name: string;
        phone: string | null;
        salon: string;
        bill_no: number;
        total: number;
        receipt_code: string | null;
      }[]
    >`select b.salon_id, b.customer_id, c.name, c.phone, s.name as salon, b.bill_no, b.total, b.receipt_code
      from bills b join customers c on c.id = b.customer_id join salons s on s.id = b.salon_id
      where b.id = ${billId} and b.voided_at is null`;
    if (!b?.phone || !b.receipt_code) return;
    const t = await automationTemplate(b.salon_id, 'RECEIPT');
    if (!t) return;
    const n = await enqueue(sql, [
      message(
        t,
        {
          salonId: b.salon_id,
          customerId: b.customer_id,
          phone: b.phone,
          kind: 'RECEIPT',
          dedupeKey: `RECEIPT:${billId}`,
        },
        {
          salon_name: b.salon,
          first_name: firstName(b.name),
          bill_no: String(b.bill_no),
          amount: `₹${b.total.toLocaleString('en-IN')}`,
          link: appUrl(`/r/${b.receipt_code}`),
        }
      ),
    ]);
    if (n) soon(() => drainQueue(25));
  } catch (e) {
    console.error('whatsapp receipt failed', e);
  }
}

// ---- opt-out ----------------------------------------------------------------------------------

export async function setClientOptOut(
  salonId: string,
  actorId: string,
  customerId: string,
  optedOut: boolean
): Promise<Result> {
  const [c] = await sql<{ source: string | null; at: Date | null }[]>`
    select wa_opt_out_source as source, wa_opted_out_at as at from customers
    where id = ${customerId} and salon_id = ${salonId}`;
  if (!c) return { ok: false, error: 'That client was not found.' };
  if (!optedOut && c.at && c.source === 'REPLY')
    return {
      ok: false,
      error: 'This client replied STOP. Only they can turn messages back on, by replying START.',
    };
  await sql`
    update customers set
      wa_opted_out_at = ${optedOut ? sql`coalesce(wa_opted_out_at, now())` : null},
      wa_opt_out_source = ${optedOut ? sql`coalesce(wa_opt_out_source, 'OWNER')` : null},
      updated_at = now()
    where id = ${customerId} and salon_id = ${salonId}`;
  await audit({
    actorId,
    action: optedOut ? 'whatsapp.client_opted_out' : 'whatsapp.client_opted_in',
    targetType: 'customer',
    targetId: customerId,
    salonId,
  });
  return { ok: true };
}

// ---- the dispatcher (run every few minutes) ---------------------------------------------------

export interface DispatchResult {
  campaigns: number;
  reminders: number;
  expiries: number;
  winBacks: number;
  sent: number;
  failed: number;
}

/** Queues what is due (scheduled campaigns, reminders, plan expiry, win-back), then sends. */
export async function runDispatch(
  now = new Date(),
  opts: { send?: boolean } = {}
): Promise<DispatchResult> {
  const out: DispatchResult = {
    campaigns: 0,
    reminders: 0,
    expiries: 0,
    winBacks: 0,
    sent: 0,
    failed: 0,
  };

  // Marketing (campaigns, plan expiry, win-back) only goes out for Pro salons.
  const proOf = new Map<string, boolean>();
  const isPro = async (id: string) => {
    if (!proOf.has(id)) proOf.set(id, (await getEntitlements(id)).pro);
    return proOf.get(id)!;
  };

  const due = await sql<{ id: string; salon_id: string }[]>`
    select id, salon_id from wa_campaigns where status = 'SCHEDULED' and send_at <= ${now}
    order by send_at limit 20`;
  for (const c of due) {
    // A salon that moved to Basic keeps its scheduled campaign until it is Pro again.
    if (!(await isPro(c.salon_id))) continue;
    try {
      await queueCampaign(c.id);
      out.campaigns++;
    } catch (e) {
      console.error('campaign queue failed', c.id, e);
    }
  }

  const templates = await sql<{ name: string; id: string; body: string; fields: string[] }[]>`
    select name, id, body, fields from wa_templates where salon_id is null and status = 'APPROVED'`;
  const builtIn = (key: AutomationKey) => {
    const a = AUTOMATIONS.find((x) => x.key === key)!;
    return templates.find((t) => t.name === a.template) ?? null;
  };

  // Booking reminders: visits starting in the next 3 hours that were booked before that window.
  const rt = builtIn('BOOKING_REMINDER');
  if (rt) {
    const appts = await sql<ApptInfo[]>`
      ${apptInfo}
      join wa_automations w on w.salon_id = a.salon_id and w.key = 'BOOKING_REMINDER' and w.enabled
      where a.status in ('BOOKED', 'CONFIRMED') and a.source <> 'WALK_IN'
        and a.starts_at > ${now} and a.starts_at <= ${now}::timestamptz + interval '3 hours'
        and a.created_at <= a.starts_at - interval '3 hours'
        and c.phone is not null and c.wa_opted_out_at is null`;
    out.reminders = await enqueue(
      sql,
      appts.map((a) =>
        message(
          rt,
          {
            salonId: a.salon_id,
            customerId: a.customer_id,
            phone: a.phone!,
            kind: 'BOOKING_REMINDER',
            dedupeKey: `REMINDER:${a.id}`,
          },
          bookingValues(a, now)
        )
      )
    );
  }

  // Packages and memberships ending within a week (sent once per holding).
  const et = builtIn('PLAN_EXPIRY');
  if (et) {
    const plans = await sql<
      {
        id: string;
        salon_id: string;
        customer_id: string;
        name: string;
        phone: string;
        plan: string;
        kind: string;
        expires_at: Date;
        salon: string;
        slug: string;
        left: number;
      }[]
    >`
      select h.id, h.salon_id, h.customer_id, c.name, c.phone, h.name as plan, h.kind, h.expires_at,
             s.name as salon, s.slug,
             coalesce((select sum(i.sessions - i.used) from holding_items i where i.holding_id = h.id), 0)::int as left
      from holdings h
      join customers c on c.id = h.customer_id
      join salons s on s.id = h.salon_id
      join wa_automations w on w.salon_id = h.salon_id and w.key = 'PLAN_EXPIRY' and w.enabled
      where h.cancelled_at is null
        and h.expires_at > ${now}::timestamptz + interval '1 day'
        and h.expires_at <= ${now}::timestamptz + interval '7 days'
        and c.phone is not null and c.wa_opted_out_at is null`;
    out.expiries = await enqueue(
      sql,
      (await Promise.all(plans.map(async (p) => ((await isPro(p.salon_id)) ? p : null))))
        .filter((p): p is (typeof plans)[number] => !!p)
        .filter((p) => p.kind === 'MEMBERSHIP' || p.left > 0)
        .map((p) =>
          message(
            et,
            {
              salonId: p.salon_id,
              customerId: p.customer_id,
              phone: p.phone,
              kind: 'PLAN_EXPIRY',
              dedupeKey: `EXPIRY:${p.id}`,
            },
            {
              first_name: firstName(p.name),
              plan: p.plan,
              salon_name: p.salon,
              date: dayLabel(p.expires_at),
              details:
                p.kind === 'MEMBERSHIP'
                  ? 'Renew to keep your member prices'
                  : `You have ${p.left} session${p.left === 1 ? '' : 's'} left`,
              link: appUrl(`/s/${p.slug}`),
            }
          )
        )
    );
  }

  // Win-back, only in the daytime: once per client per last visit.
  const wt = builtIn('WIN_BACK');
  const hour = Number(fmt({ hour: 'numeric', hourCycle: 'h23' }).format(now));
  if (wt && hour >= 10 && hour < 19) {
    const salons = await sql<{ id: string; name: string; slug: string }[]>`
      select s.id, s.name, s.slug from wa_automations w join salons s on s.id = w.salon_id
      where w.key = 'WIN_BACK' and w.enabled`;
    for (const s of salons) {
      if (!(await isPro(s.id))) continue;
      const { members } = await segmentMembers(s.id, 'at_risk');
      // Only those who crossed into "at risk" lately, so switching it on doesn't message
      // everyone who has been away for months at once.
      const recent = members.filter(
        (m) => m.lastAt && now.getTime() - m.lastAt.getTime() < (SEG.riskDays + 14) * 864e5
      );
      out.winBacks += await enqueue(
        sql,
        recent.map((m) =>
          message(
            wt,
            {
              salonId: s.id,
              customerId: m.id,
              phone: m.phone,
              kind: 'WIN_BACK',
              dedupeKey: `WINBACK:${m.id}:${m.lastAt ? istDate(m.lastAt) : 'none'}`,
            },
            { first_name: firstName(m.name), salon_name: s.name, link: appUrl(`/s/${s.slug}`) }
          )
        )
      );
    }
  }

  if (opts.send !== false) {
    const r = await drainQueue(500);
    out.sent = r.sent;
    out.failed = r.failed;
  }
  return out;
}
