import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type postgres from 'postgres';
import { sql } from './db';
import { randomToken } from './crypto';
import { FIELD_SAMPLES, START_WORDS, STOP_WORDS } from '@/lib/whatsapp';

/**
 * WhatsApp through Meta's Cloud API, from Sanwaro's one business number.
 *
 *   META_WA_TOKEN            permanent system-user token with whatsapp_business_messaging
 *                            and whatsapp_business_management
 *   META_WA_PHONE_NUMBER_ID  the sending number's id
 *   META_WA_WABA_ID          the WhatsApp Business Account id (for templates)
 *   META_WA_APP_SECRET       to check webhook signatures
 *   META_WA_VERIFY_TOKEN     any string; the same one goes in Meta's webhook settings
 *
 * Without the token and number id nothing is sent: messages print to the server log and are
 * marked sent, and templates submitted are approved at once, so everything can be tried in dev.
 */

const GRAPH = 'https://graph.facebook.com/v21.0';
const env = () => ({
  token: process.env.META_WA_TOKEN ?? '',
  phoneId: process.env.META_WA_PHONE_NUMBER_ID ?? '',
  wabaId: process.env.META_WA_WABA_ID ?? '',
  appSecret: process.env.META_WA_APP_SECRET ?? '',
  verifyToken: process.env.META_WA_VERIFY_TOKEN ?? '',
});

export const waLive = () => !!(env().token && env().phoneId);

export function waStatus() {
  const e = env();
  return {
    live: waLive(),
    templatesLive: !!(e.token && e.wabaId),
    webhook: !!(e.appSecret && e.verifyToken),
    senderNumber: process.env.META_WA_DISPLAY_NUMBER ?? null,
  };
}

async function graph(path: string, init: { method?: string; body?: unknown } = {}) {
  const res = await fetch(`${GRAPH}/${path}`, {
    method: init.method ?? 'GET',
    headers: { Authorization: `Bearer ${env().token}`, 'Content-Type': 'application/json' },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown> & {
    error?: { message?: string; error_user_msg?: string };
  };
  if (!res.ok)
    throw new Error(
      json.error?.error_user_msg ?? json.error?.message ?? `WhatsApp error ${res.status}`
    );
  return json;
}

/** +919876543210 → 919876543210, the way Meta writes numbers. */
const metaNumber = (phone: string) => phone.replace(/\D/g, '');

function devLog(to: string, body: string) {
  console.info(`\n┌── [dev WHATSAPP] to ${to}\n│ ${body.split('\n').join('\n│ ')}\n└──\n`);
}

/** Sends one approved template; returns Meta's message id. */
export async function sendTemplate(
  phone: string,
  template: { name: string; language: string },
  params: string[],
  preview: string
): Promise<string> {
  if (!waLive()) {
    devLog(phone, preview);
    return `dev.${randomToken(12)}`;
  }
  const json = (await graph(`${env().phoneId}/messages`, {
    method: 'POST',
    body: {
      messaging_product: 'whatsapp',
      to: metaNumber(phone),
      type: 'template',
      template: {
        name: template.name,
        language: { code: template.language },
        components: params.length
          ? [
              {
                type: 'body',
                parameters: params.map((text) => ({ type: 'text', text: text || '-' })),
              },
            ]
          : [],
      },
    },
  })) as { messages?: { id: string }[] };
  const id = json.messages?.[0]?.id;
  if (!id) throw new Error('WhatsApp did not return a message id');
  return id;
}

/** Free text, allowed only within 24 hours of the client's last message. Returns the id. */
export async function sendText(phone: string, text: string): Promise<string> {
  if (!waLive()) {
    devLog(phone, text);
    return `dev.${randomToken(12)}`;
  }
  const json = (await graph(`${env().phoneId}/messages`, {
    method: 'POST',
    body: {
      messaging_product: 'whatsapp',
      to: metaNumber(phone),
      type: 'text',
      text: { body: text, preview_url: true },
    },
  })) as { messages?: { id: string }[] };
  const id = json.messages?.[0]?.id;
  if (!id) throw new Error('WhatsApp did not return a message id');
  return id;
}

/** Shows the client blue ticks on their message. Best effort. */
export async function markRead(wamid: string) {
  if (!waLive() || wamid.startsWith('dev.')) return;
  try {
    await graph(`${env().phoneId}/messages`, {
      method: 'POST',
      body: { messaging_product: 'whatsapp', status: 'read', message_id: wamid },
    });
  } catch (e) {
    console.error('whatsapp mark read failed', e);
  }
}

/** A photo, voice note or file a client sent, fetched from Meta (links expire, so on demand). */
export async function fetchMedia(
  mediaId: string
): Promise<{ data: ArrayBuffer; type: string } | null> {
  if (!env().token) return null;
  const meta = (await graph(mediaId)) as { url?: string; mime_type?: string };
  if (!meta.url) return null;
  const res = await fetch(meta.url, { headers: { Authorization: `Bearer ${env().token}` } });
  if (!res.ok) return null;
  return {
    data: await res.arrayBuffer(),
    type: meta.mime_type ?? res.headers.get('content-type') ?? 'application/octet-stream',
  };
}

/** Sends a template to Meta for review. Returns Meta's id and status. */
export async function submitToMeta(t: {
  name: string;
  language: string;
  category: string;
  meta: string;
  fields: string[];
  footer: string | null;
}): Promise<{ id: string; status: string }> {
  if (!env().token || !env().wabaId) return { id: `dev.${randomToken(8)}`, status: 'APPROVED' };
  const components: unknown[] = [
    {
      type: 'BODY',
      text: t.meta,
      ...(t.fields.length
        ? { example: { body_text: [t.fields.map((f) => FIELD_SAMPLES[f] ?? 'example')] } }
        : {}),
    },
  ];
  if (t.footer) components.push({ type: 'FOOTER', text: t.footer });
  const json = (await graph(`${env().wabaId}/message_templates`, {
    method: 'POST',
    body: { name: t.name, language: t.language, category: t.category, components },
  })) as { id: string; status: string };
  return { id: json.id, status: json.status };
}

export async function templateStatusFromMeta(metaId: string) {
  if (!env().token || metaId.startsWith('dev.')) return null;
  const json = (await graph(`${metaId}?fields=status,rejected_reason`)) as {
    status: string;
    rejected_reason?: string;
  };
  return json;
}

// ---- the queue ----------------------------------------------------------------------------

type Db = postgres.Sql | postgres.TransactionSql;

export interface QueuedMessage {
  salonId: string;
  customerId: string | null;
  phone: string;
  templateId: string;
  campaignId?: string | null;
  kind: string;
  params: string[];
  body: string;
  /** At most one message per key and salon, e.g. REMINDER:<appointment id>. */
  dedupeKey?: string | null;
}

/** Adds messages to the queue; ones already sent for the same key are skipped. */
export async function enqueue(db: Db, msgs: QueuedMessage[]): Promise<number> {
  if (!msgs.length) return 0;
  let n = 0;
  for (let i = 0; i < msgs.length; i += 500) {
    const chunk = msgs.slice(i, i + 500);
    const batch = chunk.map((m) => ({
      salonId: m.salonId,
      customerId: m.customerId,
      phone: m.phone,
      templateId: m.templateId,
      campaignId: m.campaignId ?? null,
      kind: m.kind,
      params: m.params,
      body: m.body,
      dedupeKey: m.dedupeKey ?? null,
    }));
    const rows = await db`
      insert into wa_messages (salon_id, customer_id, phone, template_id, campaign_id, kind, params, body, dedupe_key)
      select (x->>'salonId')::uuid, (x->>'customerId')::uuid, x->>'phone', (x->>'templateId')::uuid,
             (x->>'campaignId')::uuid, x->>'kind', array(select jsonb_array_elements_text(x->'params')),
             x->>'body', x->>'dedupeKey'
      from jsonb_array_elements(${db.json(batch)}::jsonb) x
      on conflict (salon_id, dedupe_key) where dedupe_key is not null do nothing
      returning id`;
    n += rows.length;
  }
  return n;
}

/**
 * Sends up to `limit` waiting messages. Each is claimed (marked SENT) before the call to Meta,
 * so two runs never send the same message; a failed call marks it FAILED with the reason.
 */
export async function drainQueue(
  limit = 200,
  campaignId?: string
): Promise<{ sent: number; failed: number }> {
  const claimed = await sql<
    {
      id: string;
      phone: string;
      params: string[];
      body: string;
      name: string;
      language: string;
      opted_out: boolean;
    }[]
  >`
    update wa_messages m set status = 'SENT', sent_at = now()
    from wa_templates t
    where t.id = m.template_id and m.id in (
      select id from wa_messages
      where status = 'QUEUED' ${campaignId ? sql`and campaign_id = ${campaignId}` : sql``}
      order by created_at limit ${limit} for update skip locked)
    returning m.id, m.phone, m.params, m.body, t.name, t.language,
      exists (select 1 from customers c where c.id = m.customer_id and c.wa_opted_out_at is not null) as opted_out`;
  let sent = 0;
  let failed = 0;
  for (const m of claimed) {
    if (m.opted_out) {
      await sql`update wa_messages set status = 'FAILED', failed_at = now(), error = 'Client opted out'
                where id = ${m.id}`;
      failed++;
      continue;
    }
    try {
      const wamid = await sendTemplate(
        m.phone,
        { name: m.name, language: m.language },
        m.params,
        m.body
      );
      await sql`update wa_messages set wamid = ${wamid} where id = ${m.id}`;
      sent++;
    } catch (e) {
      await sql`update wa_messages set status = 'FAILED', failed_at = now(),
                  error = ${String((e as Error).message).slice(0, 300)} where id = ${m.id}`;
      failed++;
    }
  }
  // A campaign is done when nothing of it is waiting any more.
  await sql`
    update wa_campaigns c set status = 'SENT', updated_at = now()
    where c.status = 'SENDING' and not exists (
      select 1 from wa_messages m where m.campaign_id = c.id and m.status = 'QUEUED')`;
  return { sent, failed };
}

// ---- Meta's webhook ---------------------------------------------------------------------------

export function verifyChallenge(params: URLSearchParams): string | null {
  const token = env().verifyToken;
  if (params.get('hub.mode') === 'subscribe' && token && params.get('hub.verify_token') === token)
    return params.get('hub.challenge');
  return null;
}

/** Checks X-Hub-Signature-256. Without an app secret only development accepts the call. */
export function signatureOk(raw: string, header: string | null): boolean {
  const secret = env().appSecret;
  if (!secret) return process.env.NODE_ENV !== 'production';
  if (!header?.startsWith('sha256=')) return false;
  const want = createHmac('sha256', secret).update(raw).digest();
  const got = Buffer.from(header.slice(7), 'hex');
  return got.length === want.length && timingSafeEqual(got, want);
}

interface MediaPart {
  id: string;
  caption?: string;
  mime_type?: string;
  filename?: string;
}

export interface InboundMessage {
  id: string;
  from: string;
  timestamp?: string;
  type: string;
  context?: { id?: string };
  text?: { body?: string };
  button?: { text?: string };
  interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
  reaction?: { emoji?: string; message_id?: string };
  location?: { name?: string; address?: string; latitude?: number; longitude?: number };
  image?: MediaPart;
  audio?: MediaPart;
  video?: MediaPart;
  document?: MediaPart;
  sticker?: MediaPart;
}

export interface WebhookBody {
  entry?: {
    changes?: {
      field?: string;
      value?: {
        statuses?: {
          id: string;
          status: string;
          errors?: { title?: string; message?: string }[];
        }[];
        messages?: InboundMessage[];
        contacts?: { wa_id?: string; profile?: { name?: string } }[];
        event?: string;
        message_template_id?: number | string;
        reason?: string | null;
      };
    }[];
  }[];
}

const RANK: Record<string, number> = { SENT: 1, DELIVERED: 2, READ: 3 };

/** Delivery receipts, STOP/START replies and template review results. */
export async function handleWebhook(body: WebhookBody) {
  for (const entry of body.entry ?? [])
    for (const change of entry.changes ?? []) {
      const v = change.value ?? {};
      for (const s of v.statuses ?? []) {
        const status = s.status.toUpperCase();
        if (status === 'FAILED') {
          const why = s.errors?.[0]?.message ?? s.errors?.[0]?.title ?? 'Failed';
          await sql`update wa_messages set status = 'FAILED', failed_at = now(), error = ${why.slice(0, 300)}
                    where wamid = ${s.id} and direction = 'OUT'`;
        } else if (RANK[status]) {
          // Receipts can arrive out of order: never step back from READ to DELIVERED.
          await sql`
            update wa_messages set status = ${status},
              delivered_at = case when ${status} in ('DELIVERED', 'READ') then coalesce(delivered_at, now()) else delivered_at end,
              read_at = case when ${status} = 'READ' then coalesce(read_at, now()) else read_at end
            where wamid = ${s.id} and direction = 'OUT' and status <> 'FAILED'
              and (case status when 'SENT' then 1 when 'DELIVERED' then 2 when 'READ' then 3 else 0 end) < ${RANK[status]}`;
        }
      }
      for (const m of v.messages ?? []) {
        const text = (m.text?.body ?? m.button?.text ?? '').trim().toLowerCase();
        const phone = `+${m.from}`;
        // One shared number, so a STOP stops messages from every salon on Sanwaro.
        if (STOP_WORDS.includes(text))
          await sql`update customers set wa_opted_out_at = now(), wa_opt_out_source = 'REPLY'
                    where phone = ${phone} and wa_opted_out_at is null`;
        else if (START_WORDS.includes(text))
          await sql`update customers set wa_opted_out_at = null, wa_opt_out_source = null
                    where phone = ${phone} and wa_opt_out_source = 'REPLY'`;
      }
      if (change.field === 'message_template_status_update' && v.message_template_id) {
        const map: Record<string, string> = {
          APPROVED: 'APPROVED',
          REJECTED: 'REJECTED',
          PAUSED: 'PAUSED',
          DISABLED: 'PAUSED',
          PENDING: 'PENDING',
        };
        const status = map[String(v.event ?? '').toUpperCase()];
        if (status)
          await sql`update wa_templates set status = ${status}, rejected_reason = ${v.reason ?? null}, updated_at = now()
                    where meta_id = ${String(v.message_template_id)}`;
      }
    }
}
