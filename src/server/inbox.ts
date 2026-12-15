import 'server-only';
import { sql } from './db';
import { audit } from './audit';
import { appUrl } from './notify';
import {
  markRead,
  sendTemplate,
  sendText,
  type InboundMessage,
  type WebhookBody,
} from './whatsapp';
import { renderBody, type WaMessageStatus } from '@/lib/whatsapp';

/**
 * The WhatsApp inbox: clients' messages to Sanwaro's number, sorted into each salon's
 * conversations, and the salon's answers. Meta allows free text only within 24 hours of the
 * client's last message; after that only an approved template.
 */

export const REPLY_WINDOW_MS = 24 * 3600e3;

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const MEDIA = ['image', 'audio', 'video', 'document', 'sticker'] as const;
const MEDIA_LABEL: Record<string, string> = {
  image: '📷 Photo',
  audio: '🎤 Voice message',
  video: '🎥 Video',
  document: '📄 File',
  sticker: 'Sticker',
};

/** What a message says, for the chat and the list. */
export function describeInbound(m: InboundMessage): {
  body: string;
  preview: string;
  mediaType: string | null;
  mediaId: string | null;
} {
  const media = MEDIA.find((k) => m.type === k && m[k]?.id);
  if (media) {
    const part = m[media]!;
    const body = (part.caption ?? part.filename ?? '').trim();
    return {
      body,
      preview: body ? `${MEDIA_LABEL[media]}: ${body}` : MEDIA_LABEL[media],
      mediaType: media,
      mediaId: part.id,
    };
  }
  let body: string;
  if (m.text?.body) body = m.text.body;
  else if (m.button?.text) body = m.button.text;
  else if (m.interactive)
    body = m.interactive.button_reply?.title ?? m.interactive.list_reply?.title ?? '';
  else if (m.reaction)
    body = m.reaction.emoji ? `Reacted ${m.reaction.emoji}` : 'Removed a reaction';
  else if (m.location) {
    const { latitude: lat, longitude: lng, name, address } = m.location;
    body = [
      `📍 ${[name, address].filter(Boolean).join(', ') || 'Location'}`,
      lat !== undefined && lng !== undefined ? `https://maps.google.com/?q=${lat},${lng}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  } else body = `[${m.type || 'message'} — open WhatsApp on the phone to see it]`;
  body = body.trim().slice(0, 4096);
  return { body, preview: body, mediaType: null, mediaId: null };
}

/**
 * Which salon a message from this number is for: the one whose message they replied to, else
 * the one that last wrote to them, else where they were last a client.
 */
export async function routeInbound(phone: string, contextId?: string | null) {
  if (contextId) {
    const [r] = await sql<{ salon_id: string }[]>`
      select salon_id from wa_messages where wamid = ${contextId}`;
    if (r) return r.salon_id;
  }
  const [last] = await sql<{ salon_id: string }[]>`
    select salon_id from wa_messages where phone = ${phone}
    order by created_at desc limit 1`;
  if (last) return last.salon_id;
  const [c] = await sql<{ salon_id: string }[]>`
    select c.salon_id from customers c
    where c.phone = ${phone}
    order by (select max(b.paid_at) from bills b where b.customer_id = c.id) desc nulls last,
             c.created_at desc
    limit 1`;
  return c?.salon_id ?? null;
}

/** Stores clients' messages from Meta's webhook. Repeats of the same message are ignored. */
export async function handleInbound(body: WebhookBody): Promise<number> {
  let stored = 0;
  for (const entry of body.entry ?? [])
    for (const change of entry.changes ?? []) {
      const v = change.value ?? {};
      const names = new Map(
        (v.contacts ?? []).map((c) => [c.wa_id ?? '', c.profile?.name?.trim() || null])
      );
      for (const m of v.messages ?? []) {
        const phone = `+${m.from.replace(/\D/g, '')}`;
        const salonId = await routeInbound(phone, m.context?.id);
        if (!salonId) {
          console.warn('whatsapp message from an unknown number', phone);
          continue;
        }
        const d = describeInbound(m);
        const at = m.timestamp ? new Date(Number(m.timestamp) * 1000) : new Date();
        const [cust] = await sql<{ id: string }[]>`
          select id from customers where salon_id = ${salonId} and phone = ${phone} limit 1`;
        const rows = await sql`
          insert into wa_messages (salon_id, customer_id, phone, kind, body, status, direction, wamid,
                                   media_type, media_id, created_at)
          values (${salonId}, ${cust?.id ?? null}, ${phone}, 'INBOUND', ${d.body}, 'RECEIVED', 'IN', ${m.id},
                  ${d.mediaType}, ${d.mediaId}, ${at})
          on conflict (wamid) where wamid is not null do nothing
          returning id`;
        if (!rows.length) continue;
        stored++;
        await sql`
          insert into wa_threads (salon_id, phone, customer_id, wa_name, last_message_at, last_preview,
                                  last_inbound_at, unread)
          values (${salonId}, ${phone}, ${cust?.id ?? null}, ${names.get(m.from) ?? null}, ${at},
                  ${d.preview.slice(0, 200)}, ${at}, 1)
          on conflict (salon_id, phone) do update set
            customer_id = coalesce(excluded.customer_id, wa_threads.customer_id),
            wa_name = coalesce(excluded.wa_name, wa_threads.wa_name),
            last_message_at = greatest(wa_threads.last_message_at, excluded.last_message_at),
            last_preview = excluded.last_preview,
            last_inbound_at = greatest(wa_threads.last_inbound_at, excluded.last_inbound_at),
            unread = wa_threads.unread + 1,
            done_at = null`;
      }
    }
  return stored;
}

// ---- the inbox --------------------------------------------------------------------------------

export type InboxFilter = 'open' | 'unread' | 'done';

export interface ThreadRow {
  id: string;
  phone: string;
  name: string;
  customerId: string | null;
  lastMessageAt: Date;
  lastPreview: string;
  lastInboundAt: Date | null;
  unread: number;
  done: boolean;
}

const threadCols = sql`
  t.id, t.phone, coalesce(c.name, t.wa_name, t.phone) as name, t.customer_id as "customerId",
  t.last_message_at as "lastMessageAt", t.last_preview as "lastPreview",
  t.last_inbound_at as "lastInboundAt", t.unread, t.done_at is not null as done`;

export async function listThreads(
  salonId: string,
  filter: InboxFilter,
  q = ''
): Promise<ThreadRow[]> {
  const term = q.trim().slice(0, 40);
  const digits = term.replace(/\D/g, '');
  return sql<ThreadRow[]>`
    select ${threadCols}
    from wa_threads t left join customers c on c.id = t.customer_id
    where t.salon_id = ${salonId}
      ${filter === 'open' ? sql`and t.done_at is null` : filter === 'unread' ? sql`and t.unread > 0` : sql`and t.done_at is not null`}
      ${
        term
          ? sql`and (coalesce(c.name, t.wa_name, '') ilike ${'%' + term + '%'}
                    ${digits.length >= 4 ? sql`or t.phone like ${'%' + digits + '%'}` : sql``})`
          : sql``
      }
    order by t.last_message_at desc
    limit 200`;
}

export async function inboxCounts(salonId: string) {
  const [r] = await sql<{ open: number; unread: number }[]>`
    select count(*) filter (where done_at is null)::int as open,
           count(*) filter (where unread > 0)::int as unread
    from wa_threads where salon_id = ${salonId}`;
  return r;
}

export interface ChatMessage {
  id: string;
  direction: 'IN' | 'OUT';
  kind: string;
  body: string;
  status: WaMessageStatus | 'RECEIVED';
  error: string | null;
  mediaType: string | null;
  createdAt: Date;
  sentBy: string | null;
  campaign: string | null;
}

export interface ThreadDetail extends ThreadRow {
  optedOut: boolean;
  windowEndsAt: Date | null;
  messages: ChatMessage[];
}

/** A conversation with everything this salon and the client sent each other. */
export async function getThread(salonId: string, threadId: string): Promise<ThreadDetail | null> {
  const [t] = await sql<(ThreadRow & { optedOut: boolean })[]>`
    select ${threadCols}, coalesce(c.wa_opted_out_at is not null, false) as "optedOut"
    from wa_threads t left join customers c on c.id = t.customer_id
    where t.id = ${threadId} and t.salon_id = ${salonId}`;
  if (!t) return null;
  const messages = await sql<ChatMessage[]>`
    select * from (
      select m.id, m.direction, m.kind, m.body, m.status, m.error, m.media_type as "mediaType",
             m.created_at as "createdAt", split_part(u.name, ' ', 1) as "sentBy", cp.name as campaign
      from wa_messages m
      left join users u on u.id = m.sent_by
      left join wa_campaigns cp on cp.id = m.campaign_id
      where m.salon_id = ${salonId} and m.phone = ${t.phone}
      order by m.created_at desc limit 300) x
    order by "createdAt"`;
  const windowEndsAt =
    t.lastInboundAt && Date.now() - t.lastInboundAt.getTime() < REPLY_WINDOW_MS
      ? new Date(t.lastInboundAt.getTime() + REPLY_WINDOW_MS)
      : null;
  return { ...t, windowEndsAt, messages };
}

/** The owner opened the conversation: clear the count and show the client blue ticks. */
export async function markThreadRead(salonId: string, threadId: string) {
  const [t] = await sql<{ phone: string }[]>`
    update wa_threads set unread = 0 where id = ${threadId} and salon_id = ${salonId} and unread > 0
    returning phone`;
  if (!t) return;
  const [last] = await sql<{ wamid: string }[]>`
    select wamid from wa_messages
    where salon_id = ${salonId} and phone = ${t.phone} and direction = 'IN' and wamid is not null
    order by created_at desc limit 1`;
  if (last) await markRead(last.wamid);
}

async function threadFor(salonId: string, threadId: string) {
  const [t] = await sql<
    {
      phone: string;
      customer_id: string | null;
      name: string | null;
      last_inbound_at: Date | null;
      opted_out: boolean;
    }[]
  >`select t.phone, t.customer_id, coalesce(c.name, t.wa_name) as name, t.last_inbound_at,
           coalesce(c.wa_opted_out_at is not null, false) as opted_out
    from wa_threads t left join customers c on c.id = t.customer_id
    where t.id = ${threadId} and t.salon_id = ${salonId}`;
  return t ?? null;
}

async function recordReply(
  salonId: string,
  actorId: string,
  threadId: string,
  m: {
    phone: string;
    customerId: string | null;
    kind: string;
    body: string;
    templateId?: string | null;
    params?: string[];
    wamid: string | null;
    error: string | null;
  }
) {
  await sql`
    insert into wa_messages (salon_id, customer_id, phone, template_id, kind, params, body, status,
                             wamid, error, sent_at, failed_at, sent_by)
    values (${salonId}, ${m.customerId}, ${m.phone}, ${m.templateId ?? null}, ${m.kind},
            ${m.params ?? []}::text[], ${m.body}, ${m.error ? 'FAILED' : 'SENT'}, ${m.wamid}, ${m.error},
            ${m.error ? null : sql`now()`}, ${m.error ? sql`now()` : null}, ${actorId})`;
  if (!m.error)
    await sql`
      update wa_threads set last_message_at = now(), last_preview = ${('You: ' + m.body).slice(0, 200)},
        unread = 0, done_at = null
      where id = ${threadId}`;
}

/** A typed answer. Only within 24 hours of the client's last message. */
export async function replyText(
  salonId: string,
  actorId: string,
  threadId: string,
  input: string
): Promise<Result> {
  const text = String(input ?? '').trim();
  if (!text) return { ok: false, error: 'Write a message.' };
  if (text.length > 4096) return { ok: false, error: 'WhatsApp allows up to 4,096 letters.' };
  const t = await threadFor(salonId, threadId);
  if (!t) return { ok: false, error: 'That conversation was not found.' };
  if (!t.last_inbound_at || Date.now() - t.last_inbound_at.getTime() >= REPLY_WINDOW_MS)
    return {
      ok: false,
      error: 'It’s been over 24 hours since they wrote, so WhatsApp only allows a template now.',
    };
  let wamid: string | null = null;
  let error: string | null = null;
  try {
    wamid = await sendText(t.phone, text);
  } catch (e) {
    error = String((e as Error).message).slice(0, 300);
  }
  await recordReply(salonId, actorId, threadId, {
    phone: t.phone,
    customerId: t.customer_id,
    kind: 'REPLY',
    body: text,
    wamid,
    error,
  });
  if (error) return { ok: false, error: `WhatsApp said: ${error}` };
  return { ok: true };
}

/** An approved template, which can start or restart a conversation at any time. */
export async function replyTemplate(
  salonId: string,
  actorId: string,
  threadId: string,
  templateId: string
): Promise<Result> {
  const t = await threadFor(salonId, threadId);
  if (!t) return { ok: false, error: 'That conversation was not found.' };
  if (t.opted_out)
    return {
      ok: false,
      error: 'This client stopped WhatsApp messages from you, so only they can write first.',
    };
  const [tpl] = await sql<
    { id: string; name: string; language: string; body: string; fields: string[] }[]
  >`select id, name, language, body, fields from wa_templates
    where id = ${templateId} and status = 'APPROVED'
      and (salon_id = ${salonId} or (salon_id is null and category = 'MARKETING'))`;
  if (!tpl) return { ok: false, error: 'Pick a template WhatsApp has approved.' };
  const [s] = await sql<{ name: string; slug: string }[]>`
    select name, slug from salons where id = ${salonId}`;
  const [last] = t.customer_id
    ? await sql<{ at: Date | null }[]>`
        select max(paid_at) as at from bills where customer_id = ${t.customer_id} and voided_at is null`
    : [{ at: null }];
  const name = t.name ?? 'there';
  const values: Record<string, string> = {
    first_name: name.trim().split(/\s+/)[0] || 'there',
    client_name: name,
    salon_name: s.name,
    last_visit: last?.at
      ? new Intl.DateTimeFormat('en-IN', {
          timeZone: 'Asia/Kolkata',
          day: 'numeric',
          month: 'short',
        }).format(last.at)
      : 'a while ago',
    link: appUrl(`/s/${s.slug}`),
  };
  const params = tpl.fields.map((f) => values[f] ?? '');
  const body = renderBody(tpl.body, values);
  let wamid: string | null = null;
  let error: string | null = null;
  try {
    wamid = await sendTemplate(t.phone, { name: tpl.name, language: tpl.language }, params, body);
  } catch (e) {
    error = String((e as Error).message).slice(0, 300);
  }
  await recordReply(salonId, actorId, threadId, {
    phone: t.phone,
    customerId: t.customer_id,
    kind: 'CHAT_TEMPLATE',
    body,
    templateId: tpl.id,
    params,
    wamid,
    error,
  });
  if (error) return { ok: false, error: `WhatsApp said: ${error}` };
  return { ok: true };
}

export async function setThreadDone(
  salonId: string,
  threadId: string,
  done: boolean
): Promise<Result> {
  const rows = await sql`
    update wa_threads set done_at = ${done ? sql`now()` : null}, unread = ${done ? 0 : sql`unread`}
    where id = ${threadId} and salon_id = ${salonId} returning id`;
  return rows.length ? { ok: true } : { ok: false, error: 'That conversation was not found.' };
}

/** Opens (or starts) the conversation with a client, from their profile. */
export async function threadForClient(
  salonId: string,
  actorId: string,
  customerId: string
): Promise<Result<{ id: string }>> {
  const [c] = await sql<{ phone: string | null }[]>`
    select phone from customers where id = ${customerId} and salon_id = ${salonId}`;
  if (!c) return { ok: false, error: 'That client was not found.' };
  if (!c.phone) return { ok: false, error: 'Add the client’s mobile number first.' };
  const [last] = await sql<{ body: string; created_at: Date }[]>`
    select body, created_at from wa_messages where salon_id = ${salonId} and phone = ${c.phone}
    order by created_at desc limit 1`;
  const [t] = await sql<{ id: string }[]>`
    insert into wa_threads (salon_id, phone, customer_id, last_message_at, last_preview)
    values (${salonId}, ${c.phone}, ${customerId}, ${last?.created_at ?? sql`now()`},
            ${(last?.body ?? '').slice(0, 200)})
    on conflict (salon_id, phone) do update set customer_id = excluded.customer_id, done_at = null
    returning id`;
  await audit({
    actorId,
    action: 'whatsapp.thread_opened',
    targetType: 'customer',
    targetId: customerId,
    salonId,
  });
  return { ok: true, id: t.id };
}

/** The media a message carries, if it belongs to this salon. */
export async function mediaFor(salonId: string, messageId: string) {
  const [m] = await sql<{ media_id: string | null; media_type: string | null }[]>`
    select media_id, media_type from wa_messages where id = ${messageId} and salon_id = ${salonId}`;
  return m?.media_id ? { id: m.media_id, type: m.media_type } : null;
}
